from decimal import Decimal
from typing import Annotated, Self
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import text
from sqlalchemy.exc import DataError

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.idempotency import claim_request
from app.identity import Database, Mutation, Principal
from app.notifications import publish_notification
from app.purchases import RequestKey

router = APIRouter(prefix="/api/v1/purchase-orders", tags=["purchase orders"])


class AcceptedLine(BaseModel):
    line_id: UUID
    accepted_quantity: Annotated[Decimal, Field(gt=0, max_digits=18, decimal_places=4)]

    @field_validator("accepted_quantity")
    @classmethod
    def canonical_quantity(cls, value: Decimal) -> Decimal:
        return value.quantize(Decimal("0.0001"))


class ReceiptInput(BaseModel):
    lines: Annotated[list[AcceptedLine], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def unique_lines(self) -> Self:
        self.lines.sort(key=lambda line: line.line_id)
        if len({line.line_id for line in self.lines}) != len(self.lines):
            raise ValueError("Each order line can appear only once per receipt.")
        return self


@router.post("/{order_id}/receipts", status_code=201, dependencies=[Mutation])
def receive_purchase(
    order_id: UUID,
    data: ReceiptInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    tenant.require(Permission.RECEIVE_PURCHASES)
    org = tenant.organization_id
    receipt_id, created = claim_request(
        db,
        org,
        user["id"],
        "purchase.receive",
        key,
        f"{order_id}:{data.model_dump_json()}",
    )
    if not created:
        return {"id": receipt_id}
    values = {"org": org, "order": order_id, "receipt": receipt_id, "actor": user["id"]}
    order = (
        db.execute(
            text("""
            SELECT status, warehouse_id FROM purchase_orders
            WHERE organization_id = :org AND id = :order FOR UPDATE
        """),
            values,
        )
        .mappings()
        .one_or_none()
    )
    if order is None:
        raise HTTPException(404, "Purchase order not found.")
    if order["status"] not in ("approved", "partially_received"):
        raise HTTPException(
            409, "Only approved or partially received orders can receive stock."
        )
    values["warehouse"] = order["warehouse_id"]
    warehouse_status = db.execute(
        text(
            "SELECT status FROM warehouses WHERE id = :warehouse AND organization_id = :org FOR SHARE"
        ),
        values,
    ).scalar_one()
    if warehouse_status != "active":
        raise HTTPException(409, "The receiving warehouse must be active.")

    order_lines = db.execute(
        text("""
            SELECT id, product_id, unit_cost, ordered_quantity - received_quantity AS remaining
            FROM purchase_order_items
            WHERE organization_id = :org AND purchase_order_id = :order
        """),
        values,
    ).mappings()
    lines = {row["id"]: row for row in order_lines}
    accepted = []
    for entry in data.lines:
        line = lines.get(entry.line_id)
        if line is None:
            raise HTTPException(404, "Purchase order line not found.")
        if entry.accepted_quantity > line["remaining"]:
            raise HTTPException(
                409,
                "Accepted quantity exceeds the remaining quantity on an order line.",
            )
        accepted.append(
            {
                **values,
                "line": entry.line_id,
                "product": line["product_id"],
                "cost": line["unit_cost"],
                "quantity": entry.accepted_quantity,
                "movement": uuid4(),
            }
        )

    # Receipt and cancellation share the order lock. Project balances in product ID order.
    accepted.sort(key=lambda row: row["product"])
    db.execute(
        text("""
            INSERT INTO purchase_receipts (id, organization_id, purchase_order_id, received_by)
            VALUES (:receipt, :org, :order, :actor)
        """),
        values,
    )
    db.execute(
        text("""
            INSERT INTO purchase_receipt_items
                (organization_id, purchase_order_id, receipt_id, purchase_order_item_id, accepted_quantity, unit_cost)
            VALUES (:org, :order, :receipt, :line, :quantity, :cost)
        """),
        accepted,
    )
    db.execute(
        text("""
            UPDATE purchase_order_items SET received_quantity = received_quantity + :quantity
            WHERE organization_id = :org AND purchase_order_id = :order AND id = :line
        """),
        accepted,
    )
    try:
        db.execute(
            text("""
                INSERT INTO inventory_movements
                    (id, organization_id, warehouse_id, product_id, actor_id, movement_type,
                     on_hand_delta, reserved_delta, source_type, source_id)
                VALUES (:movement, :org, :warehouse, :product, :actor, 'receipt',
                        :quantity, 0, 'purchase_receipt', :receipt)
            """),
            accepted,
        )
    except DataError as exc:
        if exc.orig.sqlstate != "22003":
            raise
        raise HTTPException(
            409, "The receipt would exceed the supported stock quantity."
        ) from exc

    status = db.execute(
        text("""
            UPDATE purchase_orders AS p SET updated_at = now(),
                status = CASE WHEN EXISTS (
                    SELECT 1 FROM purchase_order_items i WHERE i.organization_id = p.organization_id
                    AND i.purchase_order_id = p.id AND i.received_quantity < i.ordered_quantity
                ) THEN 'partially_received' ELSE 'received' END
            WHERE p.organization_id = :org AND p.id = :order RETURNING status
        """),
        values,
    ).scalar_one()
    record_audit(
        db,
        org,
        user["id"],
        "purchase.received",
        "purchase_order",
        order_id,
        {
            "status": status,
            "previous_status": order["status"],
            "receipt_id": str(receipt_id),
        },
    )
    publish_notification(
        db,
        org,
        "purchase",
        "Purchase receipt recorded",
        (
            "A purchase order was fully received."
            if status == "received"
            else "A purchase order was partially received."
        ),
        order_id,
    )
    return {"id": receipt_id}
