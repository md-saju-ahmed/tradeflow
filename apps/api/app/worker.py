import os
import smtplib
from email.message import EmailMessage
from typing import Any
from uuid import UUID

from celery import Celery
from sqlalchemy import text

from app.db import engine

celery = Celery("tradeflow", broker=os.getenv("REDIS_URL"))
celery.conf.update(
    task_ignore_result=True,
    task_default_queue="tradeflow",
    beat_schedule={
        "process-report-exports": {
            "task": "app.worker.process_report_exports",
            "schedule": 5.0,
            "options": {"expires": 10},
        },
        "cleanup-expired-records": {
            "task": "app.worker.cleanup_expired_records",
            "schedule": 60.0,
            "options": {"expires": 60},
        },
        "evaluate-low-stock": {
            "task": "app.worker.check_low_stock",
            "schedule": 15.0,
            "options": {"expires": 15},
        },
        "send-operational-email": {
            "task": "app.worker.process_notification_email",
            "schedule": 5.0,
            "options": {"expires": 10},
        },
    },
)


@celery.task(time_limit=40)
def check_low_stock() -> None:
    from app.notifications import evaluate_low_stock

    with engine().begin() as db:
        evaluate_low_stock(db)


@celery.task(time_limit=20)
def process_notification_email() -> None:
    from app.notifications import send_pending_notification

    with engine().begin() as db:
        send_pending_notification(db, send_email)


@celery.task(time_limit=40)
def process_report_exports() -> None:
    from app.report_exports import process_export

    with engine().begin() as db:
        process_export(db)


@celery.task(time_limit=40)
def cleanup_expired_records() -> None:
    from app.report_exports import delete_expired

    with engine().begin() as db:
        delete_expired(db)


@celery.task(bind=True, max_retries=3, ignore_result=True)
def send_password_reset(self: Any, user_id: str, digest: str, link: str) -> None:
    with engine().connect() as db:
        recipient = db.execute(
            text("""
                SELECT u.email FROM users u JOIN password_reset_tokens t ON t.user_id = u.id
                WHERE u.id = :user AND t.token_hash = :digest AND t.used_at IS NULL
                    AND t.expires_at > now() AND u.status = 'active'
            """),
            {"user": UUID(user_id), "digest": digest},
        ).scalar_one_or_none()
    if recipient is None:
        return
    deliver(
        self,
        recipient,
        "Reset your TradeFlow password",
        f"Set a new password within one hour:\n{link}",
    )


@celery.task(bind=True, max_retries=3, ignore_result=True)
def send_invitation(self: Any, invitation_id: str, link: str) -> None:
    with engine().connect() as db:
        recipient = db.execute(
            text("""
                SELECT i.email FROM invitations i JOIN organizations o ON o.id = i.organization_id
                WHERE i.id = :id AND i.accepted_at IS NULL AND i.revoked_at IS NULL
                    AND i.expires_at > now() AND o.status = 'active'
            """),
            {"id": UUID(invitation_id)},
        ).scalar_one_or_none()
    if recipient:
        deliver(
            self,
            recipient,
            "Join your team on TradeFlow",
            f"Accept your invitation within seven days:\n{link}",
        )


def send_email(recipient: str, subject: str, body: str) -> None:
    message = EmailMessage()
    message["From"] = os.getenv("MAIL_FROM", "no-reply@tradeflow.test")
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)
    with smtplib.SMTP(
        os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "1025")), timeout=5
    ) as smtp:
        smtp.send_message(message)


def deliver(task: Any, recipient: str, subject: str, body: str) -> None:
    try:
        send_email(recipient, subject, body)
    except (OSError, smtplib.SMTPException):
        if task.request.retries >= task.max_retries:
            raise RuntimeError("Could not deliver a TradeFlow email") from None
        raise task.retry(countdown=2**task.request.retries) from None
