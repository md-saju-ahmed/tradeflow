from datetime import date
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import Connection, text
from sqlalchemy.engine import RowMapping

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.fulfillment import lock_order
from app.idempotency import claim_request
from app.identity import Database, Mutation, Principal
from app.invoice_pdf import render_invoice
from app.purchases import RequestKey

router = APIRouter(prefix="/api/v1/invoices", tags=["invoices"])


class InvoiceInput(BaseModel):
    sales_order_id: UUID


class PaymentInput(BaseModel):
    amount: Annotated[Decimal, Field(gt=0, max_digits=34, decimal_places=8)]
    payment_date: date
    method: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)
    ]
    reference: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
    ]
    notes: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = (
        ""
    )


@router.post("", status_code=201, dependencies=[Mutation])
def issue_invoice(
    data: InvoiceInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    tenant.require(Permission.MANAGE_INVOICES)
    org = tenant.organization_id
    order_id = data.sales_order_id
    invoice_id, created = claim_request(
        db, org, user["id"], "invoice.issue", key, str(order_id)
    )
    if not created:
        return {"id": invoice_id}

    params = {"org": org, "order": order_id, "id": invoice_id, "actor": user["id"]}
    # Serialize numbering within the tenant, and read quantities after any order transition.
    db.execute(
        text("SELECT id FROM organizations WHERE id = :org FOR NO KEY UPDATE"), params
    )
    order = lock_order(db, params)
    if order["status"] not in ("fulfilled", "cancelled"):
        raise HTTPException(409, "Close the sales order before issuing an invoice.")
    if (
        db.execute(
            text("""
            SELECT id FROM invoices
            WHERE organization_id = :org AND sales_order_id = :order AND voided_at IS NULL
        """),
            params,
        ).scalar_one_or_none()
        is not None
    ):
        raise HTTPException(409, "This order already has an active invoice.")

    number = db.execute(
        text("""
            INSERT INTO invoices
                (id, organization_id, sales_order_id, invoice_number, issued_by, currency, total, snapshot)
            SELECT :id, :org, s.id,
                (SELECT coalesce(max(invoice_number), 0) + 1 FROM invoices WHERE organization_id = :org),
                :actor, s.currency, lines.total,
                jsonb_build_object(
                    'order_number', s.order_number,
                    'organization', jsonb_build_object(
                        'name', o.name, 'address', o.address, 'email', o.email, 'phone', o.phone),
                    'customer', jsonb_build_object(
                        'name', c.name, 'contact_person', c.contact_person,
                        'address', c.address, 'email', c.email, 'phone', c.phone),
                    'lines', lines.snapshot)
            FROM sales_orders s
            JOIN organizations o ON o.id = s.organization_id
            JOIN customers c ON c.organization_id = s.organization_id AND c.id = s.customer_id
            CROSS JOIN LATERAL (
                SELECT sum(i.fulfilled_quantity * i.unit_price) AS total,
                    jsonb_agg(jsonb_build_object(
                        'id', i.id, 'product', p.name, 'sku', p.sku,
                        'quantity', CAST(i.fulfilled_quantity AS text),
                        'unit_price', CAST(i.unit_price AS text),
                        'line_total', CAST(i.fulfilled_quantity * i.unit_price AS text)
                    ) ORDER BY i.position) AS snapshot
                FROM sales_order_items i
                JOIN products p ON p.organization_id = i.organization_id AND p.id = i.product_id
                WHERE i.organization_id = s.organization_id AND i.sales_order_id = s.id
                    AND i.fulfilled_quantity > 0
                HAVING count(*) > 0
            ) lines
            WHERE s.organization_id = :org AND s.id = :order
            RETURNING invoice_number
        """),
        params,
    ).scalar_one_or_none()
    if number is None:
        raise HTTPException(
            409, "The sales order has no fulfilled quantities to invoice."
        )

    record_audit(
        db,
        org,
        user["id"],
        "invoice.issued",
        "invoice",
        invoice_id,
        {"sales_order_id": str(order_id), "invoice_number": f"INV-{number:06d}"},
    )
    return {"id": invoice_id}


@router.get("")
def list_invoices(
    tenant: ActiveTenant,
    db: Database,
    response: Response,
    search: Annotated[str, Query(max_length=160)] = "",
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    tenant.require(Permission.MANAGE_INVOICES)
    rows = (
        db.execute(
            text("""
            SELECT id, invoice_number, issued_at, currency, CAST(total AS text) AS total,
                payment_status, voided_at,
                snapshot -> 'customer' ->> 'name' AS customer
            FROM invoices
            WHERE organization_id = :org AND (
                :search = '' OR strpos(lower(snapshot -> 'customer' ->> 'name'), lower(:search)) > 0
                OR CAST(invoice_number AS text) = :number)
            ORDER BY invoice_number DESC LIMIT 26 OFFSET :offset
        """),
            {
                "org": tenant.organization_id,
                "search": search.strip(),
                "number": search.strip().upper().removeprefix("INV-").lstrip("0"),
                "offset": offset,
            },
        )
        .mappings()
        .all()
    )
    response.headers["Cache-Control"] = "no-store"
    return {
        "items": [dict(row) for row in rows[:25]],
        "has_more": len(rows) > 25,
    }


def lock_invoice(db: Connection, params: dict) -> RowMapping:
    row = (
        db.execute(
            text("""
            SELECT payment_status, voided_at FROM invoices
            WHERE organization_id = :org AND id = :invoice FOR NO KEY UPDATE
        """),
            params,
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Invoice not found.")
    return row


@router.post("/{invoice_id}/payments", status_code=201, dependencies=[Mutation])
def record_payment(
    invoice_id: UUID,
    data: PaymentInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    tenant.require(Permission.MANAGE_INVOICES)
    org, actor = tenant.organization_id, user["id"]
    canonical = data.model_copy(update={"amount": Decimal(f"{data.amount:.8f}")})
    payment_id, created = claim_request(
        db,
        org,
        actor,
        "invoice.payment",
        key,
        f"{invoice_id}:{canonical.model_dump_json()}",
    )
    if not created:
        return {"id": payment_id}

    params = {
        "org": org,
        "invoice": invoice_id,
        "id": payment_id,
        "actor": actor,
        **canonical.model_dump(),
    }
    invoice = lock_invoice(db, params)
    if invoice["voided_at"] is not None:
        raise HTTPException(409, "Voided invoices cannot receive payments.")
    balance = db.execute(
        text("""
            SELECT i.total - coalesce((
                SELECT sum(p.amount) FROM payment_entries p
                WHERE p.organization_id = i.organization_id AND p.invoice_id = i.id
            ), 0)
            FROM invoices i WHERE i.organization_id = :org AND i.id = :invoice
        """),
        params,
    ).scalar_one()
    if data.amount > balance:
        raise HTTPException(409, "The payment exceeds the outstanding balance.")

    db.execute(
        text("""
            INSERT INTO payment_entries (id, organization_id, invoice_id, amount,
                payment_date, method, reference, notes, recorded_by)
            VALUES (:id, :org, :invoice, :amount, :payment_date, :method, :reference, :notes, :actor)
        """),
        params,
    )
    status = "paid" if data.amount == balance else "partially_paid"
    db.execute(
        text("""
            UPDATE invoices SET payment_status = :status
            WHERE organization_id = :org AND id = :invoice
        """),
        {**params, "status": status},
    )
    record_audit(
        db,
        org,
        actor,
        "invoice.payment_recorded",
        "invoice",
        invoice_id,
        {"payment_id": str(payment_id), "payment_status": status},
    )
    return {"id": payment_id}


@router.post("/{invoice_id}/actions/void", dependencies=[Mutation])
def void_invoice(
    invoice_id: UUID,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    tenant.require(Permission.VOID_INVOICES)
    org, actor = tenant.organization_id, user["id"]
    _, created = claim_request(db, org, actor, "invoice.void", key, str(invoice_id))
    if not created:
        return {"id": invoice_id}
    params = {"org": org, "invoice": invoice_id}
    invoice = lock_invoice(db, params)
    if invoice["voided_at"] is not None or invoice["payment_status"] != "unpaid":
        raise HTTPException(409, "Only active unpaid invoices can be voided.")
    db.execute(
        text("""
            UPDATE invoices SET voided_at = statement_timestamp()
            WHERE organization_id = :org AND id = :invoice
        """),
        params,
    )
    record_audit(db, org, actor, "invoice.voided", "invoice", invoice_id)
    return {"id": invoice_id}


def get_invoice(invoice_id: UUID, tenant: ActiveTenant, db: Connection) -> dict:
    tenant.require(Permission.MANAGE_INVOICES)
    row = (
        db.execute(
            text("""
            SELECT i.id, i.sales_order_id, i.invoice_number, i.issued_at, i.currency,
                CAST(i.total AS text) AS total,
                i.payment_status, i.voided_at, i.snapshot,
                coalesce(payments.entries, '[]'::jsonb) AS payments,
                CAST(coalesce(payments.total, 0) AS text) AS paid_amount,
                CAST(CASE WHEN i.voided_at IS NULL THEN i.total - coalesce(payments.total, 0) ELSE 0 END
                    AS text) AS outstanding_amount,
                CASE WHEN i.voided_at IS NOT NULL THEN (
                    SELECT r.id FROM invoices r WHERE r.organization_id = i.organization_id
                        AND r.sales_order_id = i.sales_order_id AND r.voided_at IS NULL
                ) END AS replacement_invoice_id
            FROM invoices i
            CROSS JOIN LATERAL (
                SELECT sum(p.amount) AS total,
                    jsonb_agg(jsonb_build_object(
                        'id', p.id, 'amount', CAST(p.amount AS text), 'payment_date', p.payment_date,
                        'method', p.method, 'reference', p.reference, 'notes', p.notes,
                        'recorded_by', u.name
                    ) ORDER BY p.payment_date DESC, p.recorded_at DESC, p.id) AS entries
                FROM payment_entries p JOIN users u ON u.id = p.recorded_by
                WHERE p.organization_id = i.organization_id AND p.invoice_id = i.id
            ) payments
            WHERE i.organization_id = :org AND i.id = :id
        """),
            {"org": tenant.organization_id, "id": invoice_id},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Invoice not found.")
    return dict(row)


@router.get("/{invoice_id}")
def invoice_detail(
    invoice_id: UUID, tenant: ActiveTenant, db: Database, response: Response
) -> dict:
    invoice = get_invoice(invoice_id, tenant, db)
    response.headers["Cache-Control"] = "no-store"
    return invoice


@router.get("/{invoice_id}/pdf", response_class=Response)
def download_invoice(invoice_id: UUID, tenant: ActiveTenant, db: Database) -> Response:
    invoice = get_invoice(invoice_id, tenant, db)
    number = f"INV-{invoice['invoice_number']:06d}"
    return Response(
        content=render_invoice(invoice, number),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{number}.pdf"',
            "Cache-Control": "no-store",
        },
    )
