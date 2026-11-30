from typing import Annotated
from uuid import UUID

from fastapi import Header, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import DataError, IntegrityError

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.idempotency import claim_request
from app.schemas.adjustments import AdjustmentInput
from app.services.identity import Database, Principal
from app.services.notifications import evaluate_low_stock


def create_adjustment(
    data: AdjustmentInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: Annotated[UUID, Header(alias="Idempotency-Key")],
) -> dict:
    tenant.require(Permission.MANAGE_STOCK)
    result_id, created = claim_request(
        db,
        tenant.organization_id,
        user["id"],
        "stock.adjustment",
        key,
        data.model_dump_json(),
    )
    if not created:
        return {"id": result_id}

    values = {
        **data.model_dump(),
        "id": result_id,
        "org": tenant.organization_id,
        "actor": user["id"],
    }
    warehouse = db.execute(
        text(
            "SELECT status FROM warehouses WHERE organization_id = :org AND id = :warehouse_id FOR SHARE"
        ),
        values,
    ).scalar_one_or_none()
    product = db.execute(
        text(
            "SELECT status FROM products WHERE organization_id = :org AND id = :product_id FOR SHARE"
        ),
        values,
    ).scalar_one_or_none()
    if warehouse is None or product is None:
        raise HTTPException(404, "Warehouse or product not found.")
    if warehouse != "active" or product != "active":
        raise HTTPException(409, "Select an active warehouse and product.")
    try:
        db.execute(
            text("""
                INSERT INTO inventory_movements
                    (id, organization_id, warehouse_id, product_id, actor_id, movement_type,
                     on_hand_delta, reserved_delta, source_type, source_id, reason)
                VALUES (:id, :org, :warehouse_id, :product_id, :actor, 'adjustment',
                        :quantity_delta, 0, 'stock_adjustment', :id, :reason)
            """),
            values,
        )
    except IntegrityError as exc:
        if exc.orig.diag.constraint_name != "ck_inventory_balances_quantities":
            raise
        raise HTTPException(
            409, "The adjustment would reduce stock below the reserved quantity."
        ) from exc
    except DataError as exc:
        if exc.orig.sqlstate != "22003":
            raise
        raise HTTPException(
            409, "The adjustment would exceed the supported stock quantity."
        ) from exc
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        "stock.adjusted",
        "stock_adjustment",
        result_id,
        {
            "warehouse_id": str(data.warehouse_id),
            "product_id": str(data.product_id),
            "quantity_delta": str(data.quantity_delta),
        },
    )
    evaluate_low_stock(db, tenant.organization_id, data.warehouse_id, [data.product_id])
    return {"id": result_id}
