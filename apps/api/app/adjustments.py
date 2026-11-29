from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.schemas.adjustments import AdjustmentInput as AdjustmentInput
from app.services import adjustments as service

router = APIRouter(prefix="/api/v1/inventory/adjustments", tags=["inventory"])


@router.post("", status_code=201, dependencies=[Mutation])
def create_adjustment(
    data: AdjustmentInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: Annotated[UUID, Header(alias="Idempotency-Key")],
) -> dict:
    return service.create_adjustment(data, tenant, user, db, key)
