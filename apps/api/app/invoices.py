from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy import Connection, text

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.fulfillment import lock_order
from app.idempotency import claim_request
from app.identity import Database, Mutation, Principal
from app.invoice_pdf import render_invoice
from app.purchases import RequestKey, serialize

router = APIRouter(prefix="/api/v1/invoices", tags=["invoices"])


class InvoiceInput(BaseModel):
    sales_order_id: UUID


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
            SELECT id, invoice_number, issued_at, currency, total, payment_status, voided_at,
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
        "items": [serialize(row, "total") for row in rows[:25]],
        "has_more": len(rows) > 25,
    }


def get_invoice(invoice_id: UUID, tenant: ActiveTenant, db: Connection) -> dict:
    tenant.require(Permission.MANAGE_INVOICES)
    row = (
        db.execute(
            text("""
            SELECT id, sales_order_id, invoice_number, issued_at, currency, total,
                payment_status, voided_at, snapshot
            FROM invoices WHERE organization_id = :org AND id = :id
        """),
            {"org": tenant.organization_id, "id": invoice_id},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Invoice not found.")
    return serialize(row, "total")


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
