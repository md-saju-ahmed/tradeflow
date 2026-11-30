"""Durable jobs; QStash transports opaque IDs, never private email links."""

import json
import logging
import os
from datetime import UTC, datetime, timedelta
from typing import Literal
from urllib.request import Request as HTTPRequest
from urllib.request import urlopen
from uuid import UUID, uuid4

from cryptography.fernet import Fernet
from sqlalchemy import Connection, text

from app.db import engine

logger = logging.getLogger(__name__)
Kind = Literal["invitation", "password_reset", "exports", "notifications"]


def enqueue(db: Connection, kind: Kind, payload: dict, lifetime: int = 3600) -> UUID:
    identifier = uuid4()
    encrypted = (
        Fernet(os.environ["JOB_ENCRYPTION_KEY"].encode())
        .encrypt(json.dumps(payload).encode())
        .decode()
    )
    db.execute(
        text("""
        INSERT INTO background_jobs (id, kind, payload, expires_at)
        VALUES (:id, :kind, :payload, :expiry)
    """),
        {
            "id": identifier,
            "kind": kind,
            "payload": encrypted,
            "expiry": datetime.now(UTC) + timedelta(seconds=lifetime),
        },
    )
    return identifier


def dispatch_due() -> None:
    if os.getenv("JOB_TRANSPORT", "local") != "qstash":
        return
    # Publishing failure leaves the transactionally persisted job recoverable.
    try:
        with engine().begin() as db:
            rows = db.execute(text("""
                SELECT id FROM background_jobs WHERE status = 'pending'
                  AND available_at <= now() AND expires_at > now()
                  AND (published_at IS NULL OR published_at < now() - interval '15 minutes')
                ORDER BY available_at, id LIMIT 10 FOR UPDATE SKIP LOCKED
            """)).scalars().all()
            for identifier in rows:
                destination = (
                    os.environ["JOB_CALLBACK_ORIGIN"].rstrip("/")
                    + f"/api/v1/jobs/{identifier}"
                )
                request = HTTPRequest(
                    "https://qstash.upstash.io/v2/publish/" + destination,
                    data=b"{}",
                    method="POST",
                    headers={
                        "Authorization": "Bearer " + os.environ["QSTASH_TOKEN"],
                        "Content-Type": "application/json",
                        "Upstash-Retries": "3",
                        "Upstash-Deduplication-Id": str(identifier),
                    },
                )
                with urlopen(request, timeout=5) as response:
                    response.read()
                db.execute(
                    text(
                        "UPDATE background_jobs SET published_at = now() WHERE id = :id"
                    ),
                    {"id": identifier},
                )
    except Exception:
        # Do not log provider request objects, credentials, or payloads.
        logger.warning("Job publishing deferred; pending jobs remain in PostgreSQL")


def execute(identifier: UUID) -> bool:
    from app import worker

    success = True
    with engine().begin() as db:
        row = (
            db.execute(
                text(
                    "SELECT * FROM background_jobs WHERE id = :id FOR UPDATE SKIP LOCKED"
                ),
                {"id": identifier},
            )
            .mappings()
            .one_or_none()
        )
        if row is None:
            return False  # A concurrent consumer must retry rather than acknowledge.
        if row["status"] != "pending":
            return True
        if row["expires_at"] <= datetime.now(UTC):
            db.execute(
                text(
                    "UPDATE background_jobs SET status = 'expired', payload = NULL, finished_at = now() WHERE id = :id"
                ),
                {"id": identifier},
            )
            return True
        if row["available_at"] > datetime.now(UTC):
            return False
        try:
            payload = json.loads(
                Fernet(os.environ["JOB_ENCRYPTION_KEY"].encode()).decrypt(
                    row["payload"].encode()
                )
            )
            if row["kind"] == "invitation":
                worker.send_invitation(**payload)
            elif row["kind"] == "password_reset":
                worker.send_password_reset(**payload)
            elif row["kind"] == "exports":
                worker.process_report_exports()
            elif row["kind"] == "notifications":
                worker.process_notification_email()
            else:
                raise ValueError("Unknown persisted job kind")
        except Exception:
            success = False
            logger.warning("Job %s attempt failed", identifier)
        attempts = row["attempts"] + 1
        status = "completed" if success else "failed" if attempts == 4 else "pending"
        db.execute(
            text("""
            UPDATE background_jobs SET attempts = :attempts, status = :status,
              available_at = now() + (:delay * interval '1 second'), published_at = NULL,
              payload = CASE WHEN :status = 'pending' THEN payload ELSE NULL END,
              finished_at = CASE WHEN :status = 'pending' THEN NULL ELSE now() END
            WHERE id = :id
        """),
            {
                "id": identifier,
                "attempts": attempts,
                "status": status,
                "delay": 2**attempts,
            },
        )
    return success or status == "failed"


def maintenance() -> None:
    from app import worker

    with engine().begin() as db:
        if not db.scalar(text("SELECT pg_try_advisory_xact_lock(1942019)")):
            return
        worker.check_low_stock()
        for _ in range(10):
            worker.process_report_exports()
            worker.process_notification_email()
        worker.cleanup_expired_records()
        db.execute(text("""
            UPDATE background_jobs SET status = 'expired', payload = NULL, finished_at = now()
            WHERE status = 'pending' AND expires_at <= now()
        """))
        db.execute(
            text(
                "DELETE FROM background_jobs WHERE finished_at < now() - interval '7 days'"
            )
        )
    dispatch_due()


def local_runner() -> None:
    import time

    if (
        os.getenv("JOB_TRANSPORT", "local") != "local"
        or os.getenv("SESSION_COOKIE_SECURE", "true") != "false"
    ):
        raise SystemExit(
            "The local job runner requires local transport and development cookie settings."
        )
    last_maintenance = 0.0
    while True:
        try:
            with engine().connect() as db:
                identifiers = (
                    db.execute(
                        text(
                            "SELECT id FROM background_jobs WHERE status = 'pending' AND available_at <= now() ORDER BY available_at LIMIT 10"
                        )
                    )
                    .scalars()
                    .all()
                )
            for identifier in identifiers:
                execute(identifier)
            if time.monotonic() - last_maintenance >= 15:
                maintenance()
                last_maintenance = time.monotonic()
        except Exception:
            logger.warning("Local jobs deferred; will retry")
        time.sleep(1)


if __name__ == "__main__":
    local_runner()
