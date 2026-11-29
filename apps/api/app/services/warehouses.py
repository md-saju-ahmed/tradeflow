from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import HTTPException, Query
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.schemas.warehouses import WarehouseInput
from app.services.identity import Database, Principal

PAGE_SIZE = 25


def list_warehouses(
    tenant: ActiveTenant,
    db: Database,
    q: Annotated[str, Query(max_length=120)] = "",
    status: Literal["active", "inactive", "all"] = "active",
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    escaped = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    rows = (
        db.execute(
            text("""
            SELECT id, name, code, address, status
            FROM warehouses WHERE organization_id = :org
            AND (:status = 'all' OR status = :status)
            AND (name ILIKE :search OR code ILIKE :search)
            ORDER BY lower(name), id LIMIT :limit OFFSET :offset
        """),
            {
                "org": tenant.organization_id,
                "status": status,
                "search": f"%{escaped}%",
                "limit": PAGE_SIZE + 1,
                "offset": offset,
            },
        )
        .mappings()
        .all()
    )
    return {
        "items": [dict(row) for row in rows[:PAGE_SIZE]],
        "has_more": len(rows) > PAGE_SIZE,
    }


def warehouse_detail(warehouse_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
    row = (
        db.execute(
            text(
                "SELECT id, name, code, address, status FROM warehouses WHERE id = :id AND organization_id = :org"
            ),
            {"id": warehouse_id, "org": tenant.organization_id},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Warehouse not found.")
    return dict(row)


def warehouse_conflict(exc: IntegrityError) -> None:
    if (
        exc.orig.sqlstate == "23505"
        and exc.orig.diag.constraint_name == "uq_warehouses_code"
    ):
        raise HTTPException(
            409, "This code already belongs to a warehouse in this organization."
        ) from exc
    raise exc


def create_warehouse(
    data: WarehouseInput, tenant: ActiveTenant, user: Principal, db: Database
) -> dict:
    tenant.require(Permission.MANAGE_CATALOG)
    warehouse = uuid4()
    try:
        db.execute(
            text("""
                INSERT INTO warehouses (id, organization_id, name, code, address)
                VALUES (:id, :org, :name, upper(:code), :address)
            """),
            {"id": warehouse, "org": tenant.organization_id, **data.model_dump()},
        )
    except IntegrityError as exc:
        warehouse_conflict(exc)
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        "warehouse.created",
        "warehouse",
        warehouse,
    )
    return {"id": warehouse}


def update_warehouse(
    warehouse_id: UUID,
    data: WarehouseInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    tenant.require(Permission.MANAGE_CATALOG)
    try:
        updated = db.execute(
            text("""
                UPDATE warehouses SET name = :name, code = upper(:code), address = :address, updated_at = now()
                WHERE id = :id AND organization_id = :org RETURNING id
            """),
            {"id": warehouse_id, "org": tenant.organization_id, **data.model_dump()},
        ).scalar_one_or_none()
    except IntegrityError as exc:
        warehouse_conflict(exc)
    if updated is None:
        raise HTTPException(404, "Warehouse not found.")
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        "warehouse.updated",
        "warehouse",
        warehouse_id,
    )


def deactivate_warehouse(
    warehouse_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> None:
    tenant.require(Permission.MANAGE_CATALOG)
    values = {"id": warehouse_id, "org": tenant.organization_id}
    status = db.execute(
        text(
            "SELECT status FROM warehouses WHERE id = :id AND organization_id = :org FOR UPDATE"
        ),
        values,
    ).scalar_one_or_none()
    if status is None:
        raise HTTPException(404, "Warehouse not found.")
    if status == "inactive":
        return
    has_stock = db.execute(
        text("""
            SELECT 1 FROM inventory_balances
            WHERE organization_id = :org AND warehouse_id = :id AND on_hand_quantity <> 0
            LIMIT 1
        """),
        values,
    ).scalar_one_or_none()
    if has_stock:
        raise HTTPException(409, "This warehouse still has stock.")
    has_open_orders = db.execute(
        text("""
            SELECT 1 FROM purchase_orders WHERE organization_id = :org AND warehouse_id = :id
              AND status NOT IN ('received', 'cancelled')
            UNION ALL
            SELECT 1 FROM sales_orders WHERE organization_id = :org AND warehouse_id = :id
              AND status NOT IN ('fulfilled', 'cancelled')
            LIMIT 1
        """),
        values,
    ).scalar_one_or_none()
    if has_open_orders:
        raise HTTPException(409, "This warehouse has open orders.")
    db.execute(
        text(
            "UPDATE warehouses SET status = 'inactive', updated_at = now() WHERE id = :id AND organization_id = :org"
        ),
        values,
    )
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        "warehouse.deactivated",
        "warehouse",
        warehouse_id,
    )
