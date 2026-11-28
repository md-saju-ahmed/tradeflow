from decimal import Decimal
from typing import Annotated, Literal, Self
from uuid import UUID, uuid4

from fastapi import APIRouter, Header, HTTPException, Query
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import Connection, text

from app.access import ActiveTenant, Permission, permits
from app.audit import record_audit
from app.idempotency import claim_request
from app.identity import Database, Mutation, Principal
from app.notifications import publish_notification

router = APIRouter(prefix="/api/v1/purchase-orders", tags=["purchase orders"])
Status = Literal[
    "draft",
    "pending_approval",
    "approved",
    "partially_received",
    "received",
    "cancelled",
]
Action = Literal["submit", "approve", "cancel"]
RequestKey = Annotated[UUID, Header(alias="Idempotency-Key")]
TRANSITIONS = {
    "submit": ({"draft"}, "pending_approval"),
    "approve": ({"pending_approval"}, "approved"),
    "cancel": (
        {"draft", "pending_approval", "approved", "partially_received"},
        "cancelled",
    ),
}


class PurchaseLine(BaseModel):
    product_id: UUID
    quantity: Annotated[Decimal, Field(gt=0, max_digits=18, decimal_places=4)]
    unit_cost: Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=4)]

    @field_validator("quantity", "unit_cost")
    @classmethod
    def canonical_decimal(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.0001"))


class PurchaseDraft(BaseModel):
    supplier_id: UUID
    warehouse_id: UUID
    lines: Annotated[list[PurchaseLine], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def unique_products(self) -> Self:
        if len({line.product_id for line in self.lines}) != len(self.lines):
            raise ValueError("Each product can appear on only one line.")
        return self


def check_active_references(
    db: Connection, org: UUID, supplier: UUID, warehouse: UUID, product_ids: list[UUID]
) -> None:
    values = {
        "org": org,
        "supplier": supplier,
        "warehouse": warehouse,
        "products": product_ids,
    }
    warehouse_status = db.execute(
        text(
            "SELECT status FROM warehouses WHERE organization_id = :org AND id = :warehouse FOR SHARE"
        ),
        values,
    ).scalar_one_or_none()
    supplier_status = db.execute(
        text(
            "SELECT status FROM suppliers WHERE organization_id = :org AND id = :supplier FOR SHARE"
        ),
        values,
    ).scalar_one_or_none()
    products = (
        db.execute(
            text(
                "SELECT status FROM products WHERE organization_id = :org AND id = ANY(:products) ORDER BY id FOR SHARE"
            ),
            values,
        )
        .scalars()
        .all()
    )
    if (
        warehouse_status is None
        or supplier_status is None
        or len(products) != len(product_ids)
    ):
        raise HTTPException(404, "Supplier, warehouse, or product not found.")
    if (
        warehouse_status != "active"
        or supplier_status != "active"
        or any(status != "active" for status in products)
    ):
        raise HTTPException(409, "Select an active supplier, warehouse, and products.")


@router.post("", status_code=201, dependencies=[Mutation])
def create_purchase(
    data: PurchaseDraft,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    tenant.require(Permission.MANAGE_PURCHASES)
    order_id, created = claim_request(
        db,
        tenant.organization_id,
        user["id"],
        "purchase.create",
        key,
        data.model_dump_json(),
    )
    if not created:
        return {"id": order_id}
    org = tenant.organization_id
    # Serialize the per-organization order number allocation.
    currency = db.execute(
        text("SELECT currency FROM organizations WHERE id = :org FOR NO KEY UPDATE"),
        {"org": org},
    ).scalar_one()
    check_active_references(
        db,
        org,
        data.supplier_id,
        data.warehouse_id,
        [line.product_id for line in data.lines],
    )
    values = {
        "id": order_id,
        "org": org,
        "supplier": data.supplier_id,
        "warehouse": data.warehouse_id,
        "actor": user["id"],
        "currency": currency,
    }
    db.execute(
        text("""
            INSERT INTO purchase_orders (id, organization_id, supplier_id, warehouse_id, created_by, order_number, currency)
            SELECT :id, :org, :supplier, :warehouse, :actor, coalesce(max(order_number), 0) + 1, :currency
            FROM purchase_orders WHERE organization_id = :org
        """),
        values,
    )
    db.execute(
        text("""
            INSERT INTO purchase_order_items (id, organization_id, purchase_order_id, product_id, position, ordered_quantity, unit_cost)
            VALUES (:line, :org, :id, :product_id, :position, :quantity, :unit_cost)
        """),
        [
            {**values, **line.model_dump(), "line": uuid4(), "position": position}
            for position, line in enumerate(data.lines, start=1)
        ],
    )
    record_audit(
        db,
        org,
        user["id"],
        "purchase.created",
        "purchase_order",
        order_id,
        {"status": "draft"},
    )
    return {"id": order_id}


@router.post("/{order_id}/actions/{action}", dependencies=[Mutation])
def transition_purchase(
    order_id: UUID,
    action: Action,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    tenant.require(Permission.MANAGE_PURCHASES)
    org = tenant.organization_id
    _, created = claim_request(
        db, org, user["id"], f"purchase.{action}", key, str(order_id)
    )
    allowed, status = TRANSITIONS[action]
    if not created:
        return {"id": order_id, "status": status}
    values = {"id": order_id, "org": org}
    order = (
        db.execute(
            text(
                "SELECT status, supplier_id, warehouse_id FROM purchase_orders WHERE organization_id = :org AND id = :id FOR UPDATE"
            ),
            values,
        )
        .mappings()
        .one_or_none()
    )
    if order is None:
        raise HTTPException(404, "Purchase order not found.")
    if order["status"] not in allowed:
        raise HTTPException(
            409, "This action is unavailable for the current purchase order status."
        )
    if action != "cancel":
        products = (
            db.execute(
                text(
                    "SELECT product_id FROM purchase_order_items WHERE organization_id = :org AND purchase_order_id = :id"
                ),
                values,
            )
            .scalars()
            .all()
        )
        check_active_references(
            db, org, order["supplier_id"], order["warehouse_id"], list(products)
        )
    db.execute(
        text(
            "UPDATE purchase_orders SET status = :status, updated_at = now() WHERE organization_id = :org AND id = :id"
        ),
        {**values, "status": status},
    )
    record_audit(
        db,
        org,
        user["id"],
        f"purchase.{action}",
        "purchase_order",
        order_id,
        {"previous_status": order["status"], "status": status},
    )
    title, message = {
        "submit": (
            "Purchase approval requested",
            "A purchase order is awaiting approval.",
        ),
        "approve": (
            "Purchase order approved",
            "An approved purchase order is ready for receiving.",
        ),
        "cancel": (
            "Purchase order cancelled",
            "The outstanding quantities on a purchase order were cancelled.",
        ),
    }[action]
    publish_notification(db, org, "purchase", title, message, order_id)
    return {"id": order_id, "status": status}


ORDER_QUERY = """
    SELECT p.id, p.order_number, p.status, p.created_at, w.name AS warehouse,
        CASE WHEN :financial THEN s.name END AS supplier,
        CASE WHEN :financial THEN p.currency END AS currency,
        CASE WHEN :financial THEN (
            SELECT sum(i.line_total) FROM purchase_order_items i
            WHERE i.organization_id = p.organization_id AND i.purchase_order_id = p.id
        ) END AS total
    FROM purchase_orders p
    JOIN warehouses w ON w.organization_id = p.organization_id AND w.id = p.warehouse_id
    JOIN suppliers s ON s.organization_id = p.organization_id AND s.id = p.supplier_id
    WHERE p.organization_id = :org
"""


def serialize(row, *fields: str) -> dict:
    data = dict(row)
    for key in fields:
        if data[key] is None:
            del data[key]
        else:
            data[key] = str(data[key])
    return data


@router.get("")
def list_purchases(
    tenant: ActiveTenant,
    db: Database,
    status: Status | None = None,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    tenant.require(Permission.VIEW_PURCHASES)
    rows = (
        db.execute(
            text(
                ORDER_QUERY
                + " AND (CAST(:status AS text) IS NULL OR p.status = :status) ORDER BY p.order_number DESC LIMIT 26 OFFSET :offset"
            ),
            {
                "org": tenant.organization_id,
                "financial": permits(tenant.role, Permission.VIEW_PURCHASE_FINANCIALS),
                "status": status,
                "offset": offset,
            },
        )
        .mappings()
        .all()
    )
    return {
        "items": [serialize(row, "supplier", "currency", "total") for row in rows[:25]],
        "has_more": len(rows) > 25,
    }


@router.get("/{order_id}")
def purchase_detail(order_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
    tenant.require(Permission.VIEW_PURCHASES)
    values = {
        "org": tenant.organization_id,
        "id": order_id,
        "financial": permits(tenant.role, Permission.VIEW_PURCHASE_FINANCIALS),
    }
    order = (
        db.execute(text(ORDER_QUERY + " AND p.id = :id FOR SHARE OF p"), values)
        .mappings()
        .one_or_none()
    )
    if order is None:
        raise HTTPException(404, "Purchase order not found.")
    lines = db.execute(
        text("""
            SELECT i.id, p.name AS product, p.sku, i.ordered_quantity, i.received_quantity,
              i.ordered_quantity - i.received_quantity AS remaining_quantity,
              CASE WHEN :financial THEN i.unit_cost END AS unit_cost,
              CASE WHEN :financial THEN i.line_total END AS line_total
            FROM purchase_order_items i JOIN products p ON p.organization_id = i.organization_id AND p.id = i.product_id
            WHERE i.organization_id = :org AND i.purchase_order_id = :id ORDER BY i.position
        """),
        values,
    ).mappings()
    receipts = db.execute(
        text("""
            SELECT r.id, r.created_at, u.name AS actor, jsonb_agg(
                jsonb_build_object('line_id', i.id, 'product', p.name, 'sku', p.sku,
                    'accepted_quantity', CAST(ri.accepted_quantity AS text))
                ORDER BY i.position
            ) AS lines
            FROM purchase_receipts r
            JOIN users u ON u.id = r.received_by
            JOIN purchase_receipt_items ri ON ri.organization_id = r.organization_id
                AND ri.purchase_order_id = r.purchase_order_id AND ri.receipt_id = r.id
            JOIN purchase_order_items i ON i.organization_id = ri.organization_id
                AND i.purchase_order_id = ri.purchase_order_id AND i.id = ri.purchase_order_item_id
            JOIN products p ON p.organization_id = i.organization_id AND p.id = i.product_id
            WHERE r.organization_id = :org AND r.purchase_order_id = :id
            GROUP BY r.id, u.name ORDER BY r.created_at, r.id
        """),
        values,
    ).mappings()
    history = db.execute(
        text("""
            SELECT a.id, a.action, a.metadata ->> 'status' AS status, a.created_at, u.name AS actor
            FROM audit_logs a JOIN users u ON a.actor_id = u.id
            WHERE a.organization_id = :org AND a.entity_type = 'purchase_order' AND a.entity_id = :id
            ORDER BY a.created_at, a.id
        """),
        values,
    ).mappings()
    return {
        **serialize(order, "supplier", "currency", "total"),
        "history": [dict(row) for row in history],
        "receipts": [dict(row) for row in receipts],
        "lines": [
            serialize(
                row,
                "ordered_quantity",
                "received_quantity",
                "remaining_quantity",
                "unit_cost",
                "line_total",
            )
            for row in lines
        ],
    }
