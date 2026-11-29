from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.schemas.warehouses import WarehouseInput as WarehouseInput
from app.services import warehouses as service
from app.services.warehouses import PAGE_SIZE as PAGE_SIZE
from app.services.warehouses import warehouse_conflict as warehouse_conflict

router = APIRouter(prefix="/api/v1/warehouses", tags=["warehouses"])


@router.get("")
def list_warehouses(
    tenant: ActiveTenant,
    db: Database,
    q: Annotated[str, Query(max_length=120)] = "",
    status: Literal["active", "inactive", "all"] = "active",
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    return service.list_warehouses(tenant, db, q, status, offset)


@router.get("/{warehouse_id}")
def warehouse_detail(warehouse_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
    return service.warehouse_detail(warehouse_id, tenant, db)


@router.post("", status_code=201, dependencies=[Mutation])
def create_warehouse(
    data: WarehouseInput, tenant: ActiveTenant, user: Principal, db: Database
) -> dict:
    return service.create_warehouse(data, tenant, user, db)


@router.put("/{warehouse_id}", status_code=204, dependencies=[Mutation])
def update_warehouse(
    warehouse_id: UUID,
    data: WarehouseInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    return service.update_warehouse(warehouse_id, data, tenant, user, db)


@router.post("/{warehouse_id}/deactivate", status_code=204, dependencies=[Mutation])
def deactivate_warehouse(
    warehouse_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> None:
    return service.deactivate_warehouse(warehouse_id, tenant, user, db)
