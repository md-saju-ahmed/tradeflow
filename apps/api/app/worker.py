import os
import smtplib
from email.message import EmailMessage
from typing import Any
from uuid import UUID

from celery import Celery
from sqlalchemy import text

from app.db import engine

celery = Celery("tradeflow", broker=os.getenv("REDIS_URL"))
celery.conf.update(task_ignore_result=True, task_default_queue="tradeflow")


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
    message = EmailMessage()
    message["From"] = os.getenv("MAIL_FROM", "no-reply@tradeflow.test")
    message["To"] = recipient
    message["Subject"] = "Reset your TradeFlow password"
    message.set_content(f"Set a new password within one hour:\n{link}")
    try:
        with smtplib.SMTP(
            os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "1025")), timeout=5
        ) as smtp:
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException):
        if self.request.retries >= self.max_retries:
            raise RuntimeError("Could not deliver a password reset email") from None
        raise self.retry(countdown=2**self.request.retries) from None
