from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.schemas.purchases import PurchaseDraft as PurchaseDraft
from app.schemas.purchases import PurchaseLine as PurchaseLine
from app.services import purchases as service
from app.services.purchases import ORDER_QUERY as ORDER_QUERY
from app.services.purchases import TRANSITIONS as TRANSITIONS
from app.services.purchases import Action as Action
from app.services.purchases import RequestKey as RequestKey
from app.services.purchases import Status as Status
from app.services.purchases import check_active_references as check_active_references
from app.services.purchases import serialize as serialize

router = APIRouter(prefix="/api/v1/purchase-orders", tags=["purchase orders"])


@router.post("", status_code=201, dependencies=[Mutation])
def create_purchase(
    data: PurchaseDraft,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    return service.create_purchase(data, tenant, user, db, key)


@router.post("/{order_id}/actions/{action}", dependencies=[Mutation])
def transition_purchase(
    order_id: UUID,
    action: Action,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    return service.transition_purchase(order_id, action, tenant, user, db, key)


@router.get("")
def list_purchases(
    tenant: ActiveTenant,
    db: Database,
    status: Status | None = None,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    return service.list_purchases(tenant, db, status, offset)


@router.get("/{order_id}")
def purchase_detail(order_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
    return service.purchase_detail(order_id, tenant, db)
