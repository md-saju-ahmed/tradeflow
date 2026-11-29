from uuid import UUID

from fastapi import APIRouter, Response

from app.access import ActiveTenant
from app.identity import Database
from app.inventory import Offset, Search
from app.reports import Dates
from app.services import audit_log as service
from app.services.audit_log import AUDIT_ROWS as AUDIT_ROWS
from app.services.audit_log import AUDIT_SOURCE as AUDIT_SOURCE
from app.services.audit_log import VISIBLE_METADATA as VISIBLE_METADATA

router = APIRouter(prefix="/api/v1/audit-logs", tags=["audit log"])


@router.get("")
def list_audit_log(
    tenant: ActiveTenant,
    db: Database,
    dates: Dates,
    response: Response,
    actor: Search = "",
    action: Search = "",
    entity: Search = "",
    offset: Offset = 0,
) -> dict:
    return service.list_audit_log(
        tenant, db, dates, response, actor, action, entity, offset
    )


@router.get("/{entry_id}")
def audit_detail(
    entry_id: UUID, tenant: ActiveTenant, db: Database, response: Response
) -> dict:
    return service.audit_detail(entry_id, tenant, db, response)
