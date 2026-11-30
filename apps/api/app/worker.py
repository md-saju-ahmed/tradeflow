import os
import smtplib
import ssl
from email.message import EmailMessage
from uuid import UUID

from sqlalchemy import text

from app.db import engine


def check_low_stock() -> None:
    from app.notifications import evaluate_low_stock

    with engine().begin() as db:
        evaluate_low_stock(db)


def process_notification_email() -> None:
    from app.notifications import send_pending_notification

    with engine().begin() as db:
        send_pending_notification(db, send_email)


def process_report_exports() -> None:
    from app.report_exports import process_export

    with engine().begin() as db:
        process_export(db)


def cleanup_expired_records() -> None:
    from app.report_exports import delete_expired

    with engine().begin() as db:
        delete_expired(db)


def send_password_reset(user_id: str, digest: str, link: str) -> None:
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
    send_email(
        recipient,
        "Reset your TradeFlow password",
        f"Set a new password within one hour:\n{link}",
    )


def send_invitation(invitation_id: str, link: str) -> None:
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
        send_email(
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
    use_ssl = os.getenv("SMTP_SSL", "false").lower() == "true"
    use_starttls = os.getenv("SMTP_STARTTLS", "false").lower() == "true"
    if use_ssl and use_starttls:
        raise ValueError("Choose either SMTP_SSL or SMTP_STARTTLS.")
    connection = smtplib.SMTP_SSL if use_ssl else smtplib.SMTP
    options = {"context": ssl.create_default_context()} if use_ssl else {}
    with connection(
        os.environ["SMTP_HOST"],
        int(os.getenv("SMTP_PORT", "465" if use_ssl else "1025")),
        timeout=10,
        **options,
    ) as smtp:
        if use_starttls:
            smtp.starttls(context=ssl.create_default_context())
        username = os.getenv("SMTP_USERNAME")
        if username:
            smtp.login(username, os.environ["SMTP_PASSWORD"])
        smtp.send_message(message)
