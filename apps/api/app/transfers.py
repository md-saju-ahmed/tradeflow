from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.schemas.transfers import TransferInput as TransferInput
from app.services import transfers as service

router = APIRouter(prefix="/api/v1/inventory/transfers", tags=["inventory"])


@router.post("", status_code=201, dependencies=[Mutation])
def create_transfer(
    data: TransferInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: Annotated[UUID, Header(alias="Idempotency-Key")],
) -> dict:
    return service.create_transfer(data, tenant, user, db, key)
