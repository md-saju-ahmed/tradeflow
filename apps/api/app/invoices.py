from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.purchases import RequestKey
from app.schemas.invoices import InvoiceInput as InvoiceInput
from app.schemas.invoices import PaymentInput as PaymentInput
from app.services import invoices as service
from app.services.invoices import get_invoice as get_invoice
from app.services.invoices import lock_invoice as lock_invoice

router = APIRouter(prefix="/api/v1/invoices", tags=["invoices"])


@router.post("", status_code=201, dependencies=[Mutation])
def issue_invoice(
    data: InvoiceInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    return service.issue_invoice(data, tenant, user, db, key)


@router.get("")
def list_invoices(
    tenant: ActiveTenant,
    db: Database,
    response: Response,
    search: Annotated[str, Query(max_length=160)] = "",
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    return service.list_invoices(tenant, db, response, search, offset)


@router.post("/{invoice_id}/payments", status_code=201, dependencies=[Mutation])
def record_payment(
    invoice_id: UUID,
    data: PaymentInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    return service.record_payment(invoice_id, data, tenant, user, db, key)


@router.post("/{invoice_id}/actions/void", dependencies=[Mutation])
def void_invoice(
    invoice_id: UUID,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
) -> dict:
    return service.void_invoice(invoice_id, tenant, user, db, key)


@router.get("/{invoice_id}")
def invoice_detail(
    invoice_id: UUID, tenant: ActiveTenant, db: Database, response: Response
) -> dict:
    return service.invoice_detail(invoice_id, tenant, db, response)


@router.get("/{invoice_id}/pdf", response_class=Response)
def download_invoice(invoice_id: UUID, tenant: ActiveTenant, db: Database) -> Response:
    return service.download_invoice(invoice_id, tenant, db)
