from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query, Response

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.purchases import RequestKey
from app.schemas.sales import SalesDraft as SalesDraft
from app.schemas.sales import SalesLine as SalesLine
from app.services import sales as service
from app.services.sales import ORDER_QUERY as ORDER_QUERY
from app.services.sales import Status as Status
from app.services.sales import check_active_references as check_active_references

router = APIRouter(prefix="/api/v1/sales-orders", tags=["sales orders"])


@router.post("", status_code=201, dependencies=[Mutation])
def create_sale(
    data: SalesDraft,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    return service.create_sale(data, tenant, user, db, key)


@router.post("/{order_id}/actions/confirm", dependencies=[Mutation])
def confirm_sale(
    order_id: UUID, tenant: ActiveTenant, user: Principal, db: Database, key: RequestKey
) -> dict:
    return service.confirm_sale(order_id, tenant, user, db, key)


@router.get("/availability")
def sale_availability(
    warehouse_id: UUID,
    product_id: UUID,
    tenant: ActiveTenant,
    db: Database,
    response: Response,
) -> dict:
    return service.sale_availability(warehouse_id, product_id, tenant, db, response)


@router.get("")
def list_sales(
    tenant: ActiveTenant,
    db: Database,
    status: Status | Literal["awaiting_fulfillment"] | None = None,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    return service.list_sales(tenant, db, status, offset)


@router.get("/{order_id}")
def sale_detail(order_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
    return service.sale_detail(order_id, tenant, db)
