from uuid import UUID

from fastapi import APIRouter

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.purchases import RequestKey
from app.schemas.fulfillment import FulfilledLine as FulfilledLine
from app.schemas.fulfillment import FulfillmentInput as FulfillmentInput
from app.services import fulfillment as service
from app.services.fulfillment import append_movements as append_movements
from app.services.fulfillment import lock_order as lock_order
from app.services.fulfillment import outstanding_lines as outstanding_lines

router = APIRouter(prefix="/api/v1/sales-orders", tags=["sales orders"])


@router.post("/{order_id}/fulfillments", status_code=201, dependencies=[Mutation])
def fulfill_sale(
    order_id: UUID,
    data: FulfillmentInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    return service.fulfill_sale(order_id, data, tenant, user, db, key)


@router.post("/{order_id}/actions/cancel", dependencies=[Mutation])
def cancel_sale(
    order_id: UUID, tenant: ActiveTenant, user: Principal, db: Database, key: RequestKey
) -> dict:
    return service.cancel_sale(order_id, tenant, user, db, key)
