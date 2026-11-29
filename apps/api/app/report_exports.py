from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.purchases import RequestKey
from app.schemas.report_exports import ExportInput as ExportInput
from app.schemas.report_exports import ExportTooLarge as ExportTooLarge
from app.schemas.report_exports import FilterText as FilterText
from app.schemas.report_exports import ReportKind as ReportKind
from app.services import report_exports as service
from app.services.report_exports import MAX_ATTEMPTS as MAX_ATTEMPTS
from app.services.report_exports import MAX_BYTES as MAX_BYTES
from app.services.report_exports import MAX_ROWS as MAX_ROWS
from app.services.report_exports import PERMISSION as PERMISSION
from app.services.report_exports import STATUS_COLUMNS as STATUS_COLUMNS
from app.services.report_exports import can_export as can_export
from app.services.report_exports import delete_expired as delete_expired
from app.services.report_exports import export_status as export_status
from app.services.report_exports import find_export as find_export
from app.services.report_exports import generate_csv as generate_csv
from app.services.report_exports import logger as logger
from app.services.report_exports import process_export as process_export
from app.services.report_exports import requester_can_export as requester_can_export
from app.services.report_exports import require_export as require_export
from app.services.report_exports import safe_cell as safe_cell

router = APIRouter(prefix="/api/v1/report-exports", tags=["report exports"])


@router.post("", status_code=202, dependencies=[Mutation])
def request_export(
    data: ExportInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
    response: Response,
) -> dict:
    return service.request_export(data, tenant, user, db, key, response)


@router.get("")
def latest_export(
    data: Annotated[ExportInput, Query()],
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    response: Response,
) -> dict:
    return service.latest_export(data, tenant, user, db, response)


@router.get("/{export_id}")
def get_export(
    export_id: UUID,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    response: Response,
) -> dict:
    return service.get_export(export_id, tenant, user, db, response)


@router.get("/{export_id}/download", response_class=Response)
def download_export(
    export_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> Response:
    return service.download_export(export_id, tenant, user, db)
