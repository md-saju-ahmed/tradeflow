import logging
from collections.abc import Callable
from smtplib import SMTPException
from typing import Annotated, Literal
from uuid import UUID

from fastapi import HTTPException, Query, Response
from sqlalchemy import Connection, text

from app.access import ActiveTenant, Permission, Role, permits
from app.schemas.notifications import NotificationPreferences
from app.services.identity import Database, Principal
from app.services.inventory import Offset
from app.services.jobs import enqueue
from app.services.reports import BELOW_THRESHOLD, THRESHOLD_SOURCE

logger = logging.getLogger(__name__)

Kind = Literal["low_stock", "purchase", "sale", "team"]

PERMISSIONS = {
    "low_stock": Permission.VIEW_LOW_STOCK_REPORT,
    "purchase": Permission.VIEW_PURCHASES,
    "sale": Permission.VIEW_SALES,
    "team": Permission.VIEW_TEAM,
}


def publish_notification(
    db: Connection,
    org: UUID,
    kind: Kind,
    title: str,
    message: str,
    target_id: UUID | None = None,
) -> None:
    statuses = db.execute(
        text("""
            INSERT INTO notifications (organization_id, recipient_id, kind, title, message, target_id, email_status)
            SELECT m.organization_id, m.user_id, :kind, :title, :message, :target,
                CASE WHEN (:kind = 'low_stock' AND u.low_stock_email)
                    OR (:kind IN ('purchase', 'sale') AND u.order_email)
                    THEN 'pending' ELSE 'skipped' END
            FROM memberships m
            JOIN users u ON u.id = m.user_id AND u.status = 'active'
            WHERE m.organization_id = :org AND m.status = 'active' AND m.role = ANY(:roles)
            RETURNING email_status
        """),
        {
            "org": org,
            "kind": kind,
            "title": title,
            "message": message,
            "target": target_id,
            "roles": [role.value for role in Role if permits(role, PERMISSIONS[kind])],
        },
    )

    if "pending" in statuses.scalars().all():
        enqueue(db, "notifications", {})


def evaluate_low_stock(
    db: Connection,
    org: UUID | None = None,
    warehouse: UUID | None = None,
    products: list[UUID] | None = None,
) -> None:
    scope = (
        ""
        if org is None
        else """
        AND t.organization_id = :org AND t.warehouse_id = :warehouse
        AND t.product_id = ANY(:products)
    """
    )
    # Stock-changing transactions wait for an in-progress check; maintenance skips it.
    locking = (
        "LIMIT 100 FOR UPDATE OF t SKIP LOCKED" if org is None else "FOR UPDATE OF t"
    )
    alerts = (
        db.execute(
            text(f"""
            SELECT t.id, t.organization_id, p.name AS product, p.sku, w.name AS warehouse,
                t.threshold::text AS threshold, coalesce(i.available_quantity, 0)::text AS available
            {THRESHOLD_SOURCE}
            AND EXISTS (SELECT 1 FROM organizations o WHERE o.id = t.organization_id AND o.status = 'active')
            AND NOT t.alerted AND {BELOW_THRESHOLD}
            {scope}
            ORDER BY t.id {locking}
        """),
            {"org": org, "warehouse": warehouse, "products": products},
        )
        .mappings()
        .all()
    )
    for alert in alerts:
        db.execute(
            text("UPDATE stock_thresholds SET alerted = true WHERE id = :id"),
            {"id": alert["id"]},
        )
        publish_notification(
            db,
            alert["organization_id"],
            "low_stock",
            "Stock below threshold",
            f'{alert["product"]} ({alert["sku"]}) at {alert["warehouse"]} has '
            f'{alert["available"]} available. The threshold is {alert["threshold"]}.',
        )


def send_pending_notification(
    db: Connection, send: Callable[[str, str, str], None]
) -> None:
    entry = (
        db.execute(
            text("""
            SELECT n.id, n.kind, n.title, n.message, n.email_attempts, o.name AS organization,
                u.email, m.role, u.low_stock_email, u.order_email
            FROM notifications n
            LEFT JOIN organizations o ON o.id = n.organization_id AND o.status = 'active'
            LEFT JOIN memberships m ON m.organization_id = n.organization_id
                AND m.user_id = n.recipient_id AND m.status = 'active'
            LEFT JOIN users u ON u.id = n.recipient_id AND u.status = 'active'
            WHERE n.email_status = 'pending' AND n.next_email_attempt_at <= statement_timestamp()
            ORDER BY n.next_email_attempt_at, n.id LIMIT 1 FOR UPDATE OF n SKIP LOCKED
        """),
        )
        .mappings()
        .one_or_none()
    )
    if entry is None:
        return
    kind = entry["kind"]
    opted_in = entry["low_stock_email"] if kind == "low_stock" else entry["order_email"]
    status = "skipped"
    attempts = entry["email_attempts"]
    if (
        opted_in
        and entry["email"]
        and entry["organization"]
        and entry["role"]
        and permits(Role(entry["role"]), PERMISSIONS[kind])
    ):
        attempts += 1
        try:
            send(
                entry["email"],
                entry["title"],
                f'{entry["organization"]}\n\n{entry["message"]}',
            )
            status = "sent"
        except (OSError, SMTPException):
            status = "failed" if attempts >= 4 else "pending"
            logger.warning(
                "Notification %s email failed on attempt %s", entry["id"], attempts
            )
    db.execute(
        text("""
            UPDATE notifications SET email_status = :status, email_attempts = :attempts,
                next_email_attempt_at = statement_timestamp() + (:delay * interval '1 second')
            WHERE id = :id
        """),
        {
            "id": entry["id"],
            "status": status,
            "attempts": attempts,
            "delay": 5 * 2**attempts,
        },
    )


def inbox_scope(tenant: ActiveTenant, user: Principal) -> dict:
    return {
        "org": tenant.organization_id,
        "recipient": user["id"],
        "kinds": [
            kind
            for kind, permission in PERMISSIONS.items()
            if permits(tenant.role, permission)
        ],
    }


INBOX_SCOPE = (
    "organization_id = :org AND recipient_id = :recipient AND kind = ANY(:kinds)"
)


def list_notifications(
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    response: Response,
    kind: Kind | None = None,
    offset: Offset = 0,
    limit: Annotated[int, Query(ge=1, le=25)] = 25,
) -> dict:
    params = {
        **inbox_scope(tenant, user),
        "kind": kind,
        "offset": offset,
        "limit": limit + 1,
    }
    rows = (
        db.execute(
            text(f"""
            SELECT id, kind, title, message, target_id, created_at, read_at
            FROM notifications WHERE {INBOX_SCOPE} AND (CAST(:kind AS text) IS NULL OR kind = :kind)
            ORDER BY (read_at IS NULL) DESC, created_at DESC, id DESC LIMIT :limit OFFSET :offset
        """),
            params,
        )
        .mappings()
        .all()
    )
    unread = db.execute(
        text(
            f"SELECT count(*) FROM notifications WHERE {INBOX_SCOPE} AND read_at IS NULL"
        ),
        params,
    ).scalar_one()
    response.headers["Cache-Control"] = "no-store"
    return {
        "items": [dict(row) for row in rows[:limit]],
        "unread_count": unread,
        "has_more": len(rows) > limit,
    }


def mark_read(
    notification_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> None:
    updated = db.execute(
        text(f"""
            UPDATE notifications SET read_at = coalesce(read_at, statement_timestamp())
            WHERE {INBOX_SCOPE} AND id = :id RETURNING id
        """),
        {**inbox_scope(tenant, user), "id": notification_id},
    ).scalar_one_or_none()
    if updated is None:
        raise HTTPException(404, "Notification not found.")


def mark_all_read(tenant: ActiveTenant, user: Principal, db: Database) -> None:
    db.execute(
        text(f"""
            UPDATE notifications SET read_at = statement_timestamp()
            WHERE {INBOX_SCOPE} AND read_at IS NULL
        """),
        inbox_scope(tenant, user),
    )


def get_preferences(
    user: Principal, db: Database, response: Response
) -> NotificationPreferences:
    row = (
        db.execute(
            text("SELECT low_stock_email, order_email FROM users WHERE id = :id"),
            {"id": user["id"]},
        )
        .mappings()
        .one()
    )
    response.headers["Cache-Control"] = "no-store"
    return NotificationPreferences(**row)


def save_preferences(
    data: NotificationPreferences, user: Principal, db: Database
) -> None:
    db.execute(
        text("""
            UPDATE users SET low_stock_email = :low_stock_email, order_email = :order_email, updated_at = now()
            WHERE id = :id
        """),
        {"id": user["id"], **data.model_dump()},
    )
