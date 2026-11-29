from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.inventory import Offset
from app.schemas.notifications import NotificationPreferences as NotificationPreferences
from app.services import notifications as service
from app.services.notifications import INBOX_SCOPE as INBOX_SCOPE
from app.services.notifications import PERMISSIONS as PERMISSIONS
from app.services.notifications import Kind as Kind
from app.services.notifications import evaluate_low_stock as evaluate_low_stock
from app.services.notifications import inbox_scope as inbox_scope
from app.services.notifications import logger as logger
from app.services.notifications import publish_notification as publish_notification
from app.services.notifications import (
    send_pending_notification as send_pending_notification,
)

router = APIRouter(prefix="/api/v1", tags=["notifications"])


@router.get("/notifications")
def list_notifications(
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    response: Response,
    kind: Kind | None = None,
    offset: Offset = 0,
    limit: Annotated[int, Query(ge=1, le=25)] = 25,
) -> dict:
    return service.list_notifications(tenant, user, db, response, kind, offset, limit)


@router.put(
    "/notifications/{notification_id}/read", status_code=204, dependencies=[Mutation]
)
def mark_read(
    notification_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> None:
    return service.mark_read(notification_id, tenant, user, db)


@router.put("/notifications/read-all", status_code=204, dependencies=[Mutation])
def mark_all_read(tenant: ActiveTenant, user: Principal, db: Database) -> None:
    return service.mark_all_read(tenant, user, db)


@router.get("/auth/notification-preferences")
def get_preferences(
    user: Principal, db: Database, response: Response
) -> NotificationPreferences:
    return service.get_preferences(user, db, response)


@router.put("/auth/notification-preferences", status_code=204, dependencies=[Mutation])
def save_preferences(
    data: NotificationPreferences, user: Principal, db: Database
) -> None:
    return service.save_preferences(data, user, db)
