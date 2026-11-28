from decimal import Decimal
from typing import Annotated, Self
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import Connection, text
from sqlalchemy.engine import RowMapping

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.idempotency import claim_request
from app.identity import Database, Mutation, Principal
from app.notifications import publish_notification
from app.purchases import RequestKey

router = APIRouter(prefix="/api/v1/sales-orders", tags=["sales orders"])


class FulfilledLine(BaseModel):
    line_id: UUID
    fulfilled_quantity: Annotated[Decimal, Field(gt=0, max_digits=18, decimal_places=4)]

    @field_validator("fulfilled_quantity")
    @classmethod
    def canonical_quantity(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.0001"))


class FulfillmentInput(BaseModel):
    lines: Annotated[list[FulfilledLine], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def unique_lines(self) -> Self:
        self.lines.sort(key=lambda line: line.line_id)
        if len({line.line_id for line in self.lines}) != len(self.lines):
            raise ValueError("Each order line can appear only once per fulfillment.")
        return self


def lock_order(db: Connection, params: dict) -> RowMapping:
    order = (
        db.execute(
            text("""
            SELECT status, warehouse_id FROM sales_orders
            WHERE organization_id = :org AND id = :order FOR UPDATE
        """),
            params,
        )
        .mappings()
        .one_or_none()
    )
    if order is None:
        raise HTTPException(404, "Sales order not found.")
    return order


def outstanding_lines(db: Connection, params: dict) -> list[RowMapping]:
    return list(
        db.execute(
            text("""
            SELECT i.id, i.product_id, r.outstanding_quantity
            FROM stock_reservations r JOIN sales_order_items i
                ON i.organization_id = r.organization_id AND i.sales_order_id = r.sales_order_id
               AND i.id = r.sales_order_item_id
            WHERE r.organization_id = :org AND r.sales_order_id = :order
            ORDER BY i.product_id
        """),
            params,
        ).mappings()
    )


def append_movements(db: Connection, entries: list[dict]) -> None:
    # Match confirmation and receiving: lock the warehouse before ordered product balances.
    warehouse_status = db.execute(
        text(
            "SELECT status FROM warehouses WHERE id = :warehouse AND organization_id = :org FOR SHARE"
        ),
        entries[0],
    ).scalar_one()
    if warehouse_status != "active":
        raise HTTPException(409, "The fulfillment warehouse must be active.")
    db.execute(
        text("""
            INSERT INTO inventory_movements
                (id, organization_id, warehouse_id, product_id, actor_id, movement_type,
                 on_hand_delta, reserved_delta, source_type, source_id)
            VALUES (:movement, :org, :warehouse, :product, :actor, :kind,
                    :on_hand, :reserved, :source_type, :reference)
        """),
        entries,
    )


@router.post("/{order_id}/fulfillments", status_code=201, dependencies=[Mutation])
def fulfill_sale(
    order_id: UUID,
    data: FulfillmentInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    tenant.require(Permission.FULFILL_SALES)
    org = tenant.organization_id
    fulfillment_id, created = claim_request(
        db, org, user["id"], "sale.fulfill", key, f"{order_id}:{data.model_dump_json()}"
    )
    if not created:
        return {"id": fulfillment_id}
    params = {
        "org": org,
        "order": order_id,
        "actor": user["id"],
        "reference": fulfillment_id,
    }
    order = lock_order(db, params)
    if order["status"] not in ("confirmed", "partially_fulfilled"):
        raise HTTPException(
            409, "Only confirmed or partially fulfilled orders can ship stock."
        )
    params["warehouse"] = order["warehouse_id"]
    lines = {row["id"]: row for row in outstanding_lines(db, params)}
    entries = []
    for item in data.lines:
        line = lines.get(item.line_id)
        if line is None:
            raise HTTPException(404, "Sales order line not found.")
        if item.fulfilled_quantity > line["outstanding_quantity"]:
            raise HTTPException(
                409,
                "Fulfilled quantity exceeds the outstanding reservation on an order line.",
            )
        entries.append(
            {
                **params,
                "line": item.line_id,
                "product": line["product_id"],
                "quantity": item.fulfilled_quantity,
                "on_hand": -item.fulfilled_quantity,
                "reserved": -item.fulfilled_quantity,
                "movement": uuid4(),
                "kind": "fulfillment",
                "source_type": "fulfillment",
            }
        )
    entries.sort(key=lambda entry: entry["product"])
    append_movements(db, entries)
    db.execute(
        text("""
            INSERT INTO fulfillments (id, organization_id, sales_order_id, fulfilled_by)
            VALUES (:reference, :org, :order, :actor)
        """),
        params,
    )
    db.execute(
        text("""
            INSERT INTO fulfillment_items
                (organization_id, sales_order_id, fulfillment_id, sales_order_item_id, fulfilled_quantity)
            VALUES (:org, :order, :reference, :line, :quantity)
        """),
        entries,
    )
    db.execute(
        text("""
            UPDATE stock_reservations SET consumed_quantity = consumed_quantity + :quantity, updated_at = now()
            WHERE organization_id = :org AND sales_order_id = :order AND sales_order_item_id = :line
        """),
        entries,
    )
    db.execute(
        text("""
            UPDATE sales_order_items SET fulfilled_quantity = fulfilled_quantity + :quantity
            WHERE organization_id = :org AND sales_order_id = :order AND id = :line
        """),
        entries,
    )
    status = db.execute(
        text("""
            UPDATE sales_orders AS s SET updated_at = now(),
                status = CASE WHEN EXISTS (
                    SELECT 1 FROM stock_reservations r WHERE r.organization_id = s.organization_id
                    AND r.sales_order_id = s.id AND r.outstanding_quantity > 0
                ) THEN 'partially_fulfilled' ELSE 'fulfilled' END
            WHERE s.organization_id = :org AND s.id = :order RETURNING status
        """),
        params,
    ).scalar_one()
    record_audit(
        db,
        org,
        user["id"],
        "sale.fulfilled",
        "sales_order",
        order_id,
        {
            "status": status,
            "previous_status": order["status"],
            "fulfillment_id": str(fulfillment_id),
        },
    )
    publish_notification(
        db,
        org,
        "sale",
        "Sales fulfillment recorded",
        (
            "A sales order was fully fulfilled."
            if status == "fulfilled"
            else "A sales order was partially fulfilled."
        ),
        order_id,
    )
    return {"id": fulfillment_id}


@router.post("/{order_id}/actions/cancel", dependencies=[Mutation])
def cancel_sale(
    order_id: UUID, tenant: ActiveTenant, user: Principal, db: Database, key: RequestKey
) -> dict:
    tenant.require(Permission.MANAGE_SALES)
    org = tenant.organization_id
    result = {"id": order_id, "status": "cancelled"}
    _, created = claim_request(db, org, user["id"], "sale.cancel", key, str(order_id))
    if not created:
        return result
    params = {"org": org, "order": order_id, "actor": user["id"]}
    order = lock_order(db, params)
    if order["status"] not in ("draft", "confirmed", "partially_fulfilled"):
        raise HTTPException(409, "Only open sales orders can be cancelled.")
    releases = [
        {
            **params,
            "warehouse": order["warehouse_id"],
            "reference": order_id,
            "movement": uuid4(),
            "product": row["product_id"],
            "line": row["id"],
            "on_hand": 0,
            "reserved": -row["outstanding_quantity"],
            "kind": "release",
            "source_type": "sales_order",
        }
        for row in outstanding_lines(db, params)
        if row["outstanding_quantity"] > 0
    ]
    if releases:
        append_movements(db, releases)
        db.execute(
            text("""
                UPDATE stock_reservations SET released_quantity = reserved_quantity - consumed_quantity,
                    updated_at = now()
                WHERE organization_id = :org AND sales_order_id = :order AND sales_order_item_id = :line
            """),
            releases,
        )
    db.execute(
        text(
            "UPDATE sales_orders SET status = 'cancelled', updated_at = now() WHERE organization_id = :org AND id = :order"
        ),
        params,
    )
    record_audit(
        db,
        org,
        user["id"],
        "sale.cancelled",
        "sales_order",
        order_id,
        {"status": "cancelled", "previous_status": order["status"]},
    )
    publish_notification(
        db,
        org,
        "sale",
        "Sales order cancelled",
        "The outstanding quantities on a sales order were cancelled.",
        order_id,
    )
    return result
