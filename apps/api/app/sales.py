from decimal import Decimal
from typing import Annotated, Literal, Self
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import Connection, text

from app.access import ActiveTenant, Permission, permits
from app.audit import record_audit
from app.idempotency import claim_request
from app.identity import Database, Mutation, Principal
from app.notifications import publish_notification
from app.purchases import RequestKey, serialize

router = APIRouter(prefix="/api/v1/sales-orders", tags=["sales orders"])
Status = Literal["draft", "confirmed", "partially_fulfilled", "fulfilled", "cancelled"]


class SalesLine(BaseModel):
    product_id: UUID
    quantity: Annotated[Decimal, Field(gt=0, max_digits=18, decimal_places=4)]
    unit_price: Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=4)]

    @field_validator("quantity", "unit_price")
    @classmethod
    def canonical_decimal(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.0001"))


class SalesDraft(BaseModel):
    customer_id: UUID
    warehouse_id: UUID
    lines: Annotated[list[SalesLine], Field(min_length=1, max_length=100)]
    confirm_now: bool = False

    @model_validator(mode="after")
    def unique_products(self) -> Self:
        if len({line.product_id for line in self.lines}) != len(self.lines):
            raise ValueError("Each product can appear on only one line.")
        return self


def check_active_references(
    db: Connection, org: UUID, warehouse: UUID, customer: UUID, product_ids: list[UUID]
) -> None:
    params = {
        "org": org,
        "warehouse": warehouse,
        "customer": customer,
        "products": product_ids,
    }
    warehouse_status = db.execute(
        text(
            "SELECT status FROM warehouses WHERE organization_id = :org AND id = :warehouse FOR SHARE"
        ),
        params,
    ).scalar_one_or_none()
    customer_status = db.execute(
        text(
            "SELECT status FROM customers WHERE organization_id = :org AND id = :customer FOR SHARE"
        ),
        params,
    ).scalar_one_or_none()
    products = (
        db.execute(
            text(
                "SELECT status FROM products WHERE organization_id = :org AND id = ANY(:products) ORDER BY id FOR SHARE"
            ),
            params,
        )
        .scalars()
        .all()
    )
    if (
        warehouse_status is None
        or customer_status is None
        or len(products) != len(product_ids)
    ):
        raise HTTPException(404, "Customer, warehouse, or product not found.")
    if (
        warehouse_status != "active"
        or customer_status != "active"
        or any(status != "active" for status in products)
    ):
        raise HTTPException(409, "Select an active customer, warehouse, and products.")


@router.post("", status_code=201, dependencies=[Mutation])
def create_sale(
    data: SalesDraft,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    tenant.require(Permission.MANAGE_SALES)
    org = tenant.organization_id
    order, created = claim_request(
        db, org, user["id"], "sale.create", key, data.model_dump_json()
    )
    if not created:
        return {"id": order}
    currency = db.execute(
        text("SELECT currency FROM organizations WHERE id = :org FOR NO KEY UPDATE"),
        {"org": org},
    ).scalar_one()
    check_active_references(
        db,
        org,
        data.warehouse_id,
        data.customer_id,
        [line.product_id for line in data.lines],
    )
    params = {
        "org": org,
        "order": order,
        "customer": data.customer_id,
        "warehouse": data.warehouse_id,
        "actor": user["id"],
        "currency": currency,
    }
    db.execute(
        text("""
        INSERT INTO sales_orders (id, organization_id, customer_id, warehouse_id, created_by, currency, order_number)
        SELECT :order, :org, :customer, :warehouse, :actor, :currency, coalesce(max(order_number), 0) + 1
        FROM sales_orders WHERE organization_id = :org
    """),
        params,
    )
    db.execute(
        text("""
        INSERT INTO sales_order_items (id, organization_id, sales_order_id, product_id, position, ordered_quantity, unit_price)
        VALUES (:line, :org, :order, :product_id, :position, :quantity, :unit_price)
    """),
        [
            {**params, **line.model_dump(), "line": uuid4(), "position": i}
            for i, line in enumerate(data.lines, start=1)
        ],
    )
    record_audit(
        db, org, user["id"], "sale.created", "sales_order", order, {"status": "draft"}
    )
    if data.confirm_now:
        confirm_sale(order, tenant, user, db, key)
    return {"id": order}


@router.post("/{order_id}/actions/confirm", dependencies=[Mutation])
def confirm_sale(
    order_id: UUID, tenant: ActiveTenant, user: Principal, db: Database, key: RequestKey
) -> dict:
    tenant.require(Permission.MANAGE_SALES)
    org = tenant.organization_id
    result = {"id": order_id, "status": "confirmed"}
    _, created = claim_request(db, org, user["id"], "sale.confirm", key, str(order_id))
    if not created:
        return result
    params = {"org": org, "order": order_id, "actor": user["id"]}
    order = (
        db.execute(
            text("""
        SELECT status, warehouse_id, customer_id FROM sales_orders
        WHERE organization_id = :org AND id = :order FOR UPDATE
    """),
            params,
        )
        .mappings()
        .one_or_none()
    )
    if order is None:
        raise HTTPException(404, "Sales order not found.")
    if order["status"] != "draft":
        raise HTTPException(409, "Only draft sales orders can be confirmed.")
    lines = (
        db.execute(
            text("""
        SELECT id, product_id, ordered_quantity FROM sales_order_items
        WHERE organization_id = :org AND sales_order_id = :order ORDER BY product_id
    """),
            params,
        )
        .mappings()
        .all()
    )
    products = [line["product_id"] for line in lines]
    warehouse = order["warehouse_id"]
    check_active_references(db, org, warehouse, order["customer_id"], products)
    params.update(warehouse=warehouse, products=products)
    availability = dict(
        db.execute(
            text("""
        SELECT product_id, available_quantity FROM inventory_balances
        WHERE organization_id = :org AND warehouse_id = :warehouse AND product_id = ANY(:products)
        ORDER BY product_id FOR UPDATE
    """),
            params,
        )
        .tuples()
        .all()
    )
    if any(
        availability.get(line["product_id"], Decimal(0)) < line["ordered_quantity"]
        for line in lines
    ):
        raise HTTPException(
            409, "The fulfillment warehouse does not have enough available stock."
        )
    entries = [
        {
            **params,
            "line": line["id"],
            "product": line["product_id"],
            "quantity": line["ordered_quantity"],
            "movement": uuid4(),
        }
        for line in lines
    ]
    db.execute(
        text("""
        INSERT INTO stock_reservations (organization_id, sales_order_id, sales_order_item_id, reserved_quantity)
        VALUES (:org, :order, :line, :quantity)
    """),
        entries,
    )
    db.execute(
        text("""
        INSERT INTO inventory_movements
            (id, organization_id, warehouse_id, product_id, actor_id, movement_type,
             on_hand_delta, reserved_delta, source_type, source_id)
        VALUES (:movement, :org, :warehouse, :product, :actor, 'reservation',
                0, :quantity, 'sales_order', :order)
    """),
        entries,
    )
    db.execute(
        text(
            "UPDATE sales_orders SET status = 'confirmed', updated_at = now() WHERE organization_id = :org AND id = :order"
        ),
        params,
    )
    record_audit(
        db,
        org,
        user["id"],
        "sale.confirmed",
        "sales_order",
        order_id,
        {"previous_status": "draft", "status": "confirmed"},
    )
    publish_notification(
        db,
        org,
        "sale",
        "Sales order confirmed",
        "A sales order is ready for fulfillment.",
        order_id,
    )
    return result


@router.get("/availability")
def sale_availability(
    warehouse_id: UUID,
    product_id: UUID,
    tenant: ActiveTenant,
    db: Database,
    response: Response,
) -> dict:
    tenant.require(Permission.MANAGE_SALES)
    available = db.execute(
        text("""
        SELECT coalesce(b.available_quantity, 0)
        FROM warehouses w JOIN products p ON p.organization_id = w.organization_id AND p.id = :product
        LEFT JOIN inventory_balances b ON b.organization_id = w.organization_id
            AND b.warehouse_id = w.id AND b.product_id = p.id
        WHERE w.organization_id = :org AND w.id = :warehouse AND w.status = 'active' AND p.status = 'active'
    """),
        {
            "org": tenant.organization_id,
            "warehouse": warehouse_id,
            "product": product_id,
        },
    ).scalar_one_or_none()
    if available is None:
        raise HTTPException(404, "Active warehouse or product not found.")
    response.headers["Cache-Control"] = "no-store"
    return {"available_quantity": str(available)}


ORDER_QUERY = """
    SELECT s.id, s.order_number, s.status, s.created_at, w.name AS warehouse,
        CASE WHEN :financial THEN c.name END AS customer,
        CASE WHEN :financial THEN s.currency END AS currency,
        CASE WHEN :financial THEN (
            SELECT sum(i.line_total) FROM sales_order_items i
            WHERE i.organization_id = s.organization_id AND i.sales_order_id = s.id
        ) END AS total
    FROM sales_orders s
    JOIN warehouses w ON w.organization_id = s.organization_id AND w.id = s.warehouse_id
    JOIN customers c ON c.organization_id = s.organization_id AND c.id = s.customer_id
    WHERE s.organization_id = :org
"""


@router.get("")
def list_sales(
    tenant: ActiveTenant,
    db: Database,
    status: Status | Literal["awaiting_fulfillment"] | None = None,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    tenant.require(Permission.VIEW_SALES)
    rows = (
        db.execute(
            text(ORDER_QUERY + """
                  AND (CAST(:status AS text) IS NULL OR s.status = :status OR
                       (:status = 'awaiting_fulfillment' AND s.status IN ('confirmed', 'partially_fulfilled')))
                  ORDER BY s.order_number DESC LIMIT 26 OFFSET :offset
                """),
            {
                "org": tenant.organization_id,
                "financial": permits(tenant.role, Permission.VIEW_SALES_FINANCIALS),
                "status": status,
                "offset": offset,
            },
        )
        .mappings()
        .all()
    )
    return {
        "items": [serialize(row, "customer", "currency", "total") for row in rows[:25]],
        "has_more": len(rows) > 25,
    }


@router.get("/{order_id}")
def sale_detail(order_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
    tenant.require(Permission.VIEW_SALES)
    params = {
        "org": tenant.organization_id,
        "order": order_id,
        "financial": permits(tenant.role, Permission.VIEW_SALES_FINANCIALS),
    }
    order = (
        db.execute(text(ORDER_QUERY + " AND s.id = :order FOR SHARE OF s"), params)
        .mappings()
        .one_or_none()
    )
    if order is None:
        raise HTTPException(404, "Sales order not found.")
    lines = db.execute(
        text("""
        SELECT i.id, p.name AS product, p.sku, i.ordered_quantity, i.fulfilled_quantity,
            coalesce(r.outstanding_quantity, 0) AS reserved_quantity,
            CASE WHEN :financial THEN i.unit_price END AS unit_price,
            CASE WHEN :financial THEN i.line_total END AS line_total
        FROM sales_order_items i JOIN products p ON p.organization_id = i.organization_id AND p.id = i.product_id
        LEFT JOIN stock_reservations r ON r.organization_id = i.organization_id
            AND r.sales_order_id = i.sales_order_id AND r.sales_order_item_id = i.id
        WHERE i.organization_id = :org AND i.sales_order_id = :order ORDER BY i.position
    """),
        params,
    ).mappings()
    history = db.execute(
        text("""
        SELECT a.id, a.metadata ->> 'status' AS status, a.created_at, u.name AS actor
        FROM audit_logs a JOIN users u ON a.actor_id = u.id
        WHERE a.organization_id = :org AND a.entity_type = 'sales_order' AND a.entity_id = :order
        ORDER BY CASE WHEN a.action = 'sale.created' THEN 0 ELSE 1 END, a.created_at, a.id
    """),
        params,
    ).mappings()
    fulfillments = db.execute(
        text("""
            SELECT f.id, f.created_at, u.name AS actor, jsonb_agg(
                jsonb_build_object('line_id', i.id, 'product', p.name, 'sku', p.sku,
                    'fulfilled_quantity', CAST(fi.fulfilled_quantity AS text)) ORDER BY i.position
            ) AS lines
            FROM fulfillments f
            JOIN users u ON u.id = f.fulfilled_by
            JOIN fulfillment_items fi ON fi.organization_id = f.organization_id
                AND fi.sales_order_id = f.sales_order_id AND fi.fulfillment_id = f.id
            JOIN sales_order_items i ON i.organization_id = fi.organization_id
                AND i.sales_order_id = fi.sales_order_id AND i.id = fi.sales_order_item_id
            JOIN products p ON p.organization_id = i.organization_id AND p.id = i.product_id
            WHERE f.organization_id = :org AND f.sales_order_id = :order
            GROUP BY f.id, u.name ORDER BY f.created_at, f.id
        """),
        params,
    ).mappings()
    invoice_id = None
    if permits(tenant.role, Permission.MANAGE_INVOICES) and order["status"] in (
        "fulfilled",
        "cancelled",
    ):
        invoice_id = db.execute(
            text("""
                SELECT id FROM invoices
                WHERE organization_id = :org AND sales_order_id = :order AND voided_at IS NULL
            """),
            params,
        ).scalar_one_or_none()
    return {
        **serialize(order, "customer", "currency", "total"),
        **({"active_invoice_id": invoice_id} if invoice_id else {}),
        "lines": [
            serialize(
                line,
                "ordered_quantity",
                "fulfilled_quantity",
                "reserved_quantity",
                "unit_price",
                "line_total",
            )
            for line in lines
        ],
        "history": [dict(row) for row in history],
        "fulfillments": [dict(row) for row in fulfillments],
    }
