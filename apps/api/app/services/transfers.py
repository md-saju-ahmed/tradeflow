from typing import Annotated
from uuid import UUID, uuid4

from fastapi import Header, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import DataError

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.idempotency import claim_request
from app.schemas.transfers import TransferInput
from app.services.identity import Database, Principal
from app.services.notifications import evaluate_low_stock


def create_transfer(
    data: TransferInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: Annotated[UUID, Header(alias="Idempotency-Key")],
) -> dict:
    tenant.require(Permission.MANAGE_STOCK)
    transfer_id, created = claim_request(
        db,
        tenant.organization_id,
        user["id"],
        "stock.transfer",
        key,
        data.model_dump_json(),
    )
    if not created:
        return {"id": transfer_id}

    values = {
        "org": tenant.organization_id,
        "actor": user["id"],
        "transfer": transfer_id,
        "source": data.source_warehouse_id,
        "destination": data.destination_warehouse_id,
        "product": data.product_id,
        "quantity": data.quantity,
        "outgoing": uuid4(),
        "incoming": uuid4(),
    }
    statuses = (
        db.execute(
            text("""
            SELECT status FROM warehouses WHERE organization_id = :org
                AND id IN (:source, :destination) ORDER BY id FOR SHARE
        """),
            values,
        )
        .scalars()
        .all()
    )
    product_status = db.execute(
        text(
            "SELECT status FROM products WHERE organization_id = :org AND id = :product FOR SHARE"
        ),
        values,
    ).scalar_one_or_none()
    if len(statuses) != 2 or product_status is None:
        raise HTTPException(404, "Warehouse or product not found.")
    if any(status != "active" for status in statuses) or product_status != "active":
        raise HTTPException(409, "Select active warehouses and product.")

    # Create missing projections and lock both rows in warehouse ID order.
    db.execute(
        text("""
            INSERT INTO inventory_balances (organization_id, warehouse_id, product_id)
            SELECT organization_id, id, :product FROM warehouses
            WHERE organization_id = :org AND id IN (:source, :destination)
            ORDER BY id ON CONFLICT DO NOTHING
        """),
        values,
    )
    balances = (
        db.execute(
            text("""
            SELECT warehouse_id, available_quantity FROM inventory_balances
            WHERE organization_id = :org AND product_id = :product
              AND warehouse_id IN (:source, :destination)
            ORDER BY warehouse_id FOR UPDATE
        """),
            values,
        )
        .mappings()
        .all()
    )
    available = {row["warehouse_id"]: row["available_quantity"] for row in balances}
    if available[data.source_warehouse_id] < data.quantity:
        raise HTTPException(
            409, "The source warehouse does not have enough available stock."
        )

    try:
        db.execute(
            text("""
                INSERT INTO inventory_movements
                    (id, organization_id, warehouse_id, product_id, actor_id, movement_type,
                     on_hand_delta, reserved_delta, source_type, source_id)
                VALUES
                    (:outgoing, :org, :source, :product, :actor, 'transfer_out',
                     -CAST(:quantity AS numeric), 0, 'stock_transfer', :transfer),
                    (:incoming, :org, :destination, :product, :actor, 'transfer_in',
                     :quantity, 0, 'stock_transfer', :transfer)
            """),
            values,
        )
    except DataError as exc:
        if exc.orig.sqlstate != "22003":
            raise
        raise HTTPException(
            409, "The destination would exceed the supported stock quantity."
        ) from exc
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        "stock.transferred",
        "stock_transfer",
        transfer_id,
        {
            "source_warehouse_id": str(data.source_warehouse_id),
            "destination_warehouse_id": str(data.destination_warehouse_id),
            "product_id": str(data.product_id),
            "quantity": str(data.quantity),
        },
    )
    for balance in balances:
        evaluate_low_stock(
            db, tenant.organization_id, balance["warehouse_id"], [data.product_id]
        )
    return {"id": transfer_id}
