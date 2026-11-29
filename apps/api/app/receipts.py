from uuid import UUID

from fastapi import APIRouter

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.purchases import RequestKey
from app.schemas.receipts import AcceptedLine as AcceptedLine
from app.schemas.receipts import ReceiptInput as ReceiptInput
from app.services import receipts as service

router = APIRouter(prefix="/api/v1/purchase-orders", tags=["purchase orders"])


@router.post("/{order_id}/receipts", status_code=201, dependencies=[Mutation])
def receive_purchase(
    order_id: UUID,
    data: ReceiptInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    return service.receive_purchase(order_id, data, tenant, user, db, key)
