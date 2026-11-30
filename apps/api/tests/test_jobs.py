import base64
import hashlib
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Event
from unittest.mock import MagicMock
from urllib.error import HTTPError
from uuid import uuid4

import jwt
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app import worker
from app.main import app
from app.services import jobs


@pytest.fixture
def durable(monkeypatch):
    url = os.getenv("INVENTORY_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Requires migrated PostgreSQL test database")
    database = create_engine(url)
    monkeypatch.setattr(jobs, "engine", lambda: database)
    monkeypatch.setenv("JOB_ENCRYPTION_KEY", Fernet.generate_key().decode())
    identifiers = []

    def add(payload=None, lifetime=3600, kind="exports"):
        with database.begin() as db:
            identifier = jobs.enqueue(db, kind, payload or {}, lifetime)
        identifiers.append(identifier)
        return identifier

    yield database, add
    with database.begin() as db:
        db.execute(
            text("DELETE FROM background_jobs WHERE id = ANY(:ids)"),
            {"ids": identifiers},
        )
    database.dispose()


@pytest.fixture
def email_job(durable, monkeypatch):
    database, add = durable
    user, org, invitation = uuid4(), uuid4(), uuid4()
    digest = str(uuid4())
    params = {
        "user": user,
        "org": org,
        "invitation": invitation,
        "digest": digest,
        "email": f"{user}@example.com",
    }
    with database.begin() as db:
        for query in (
            "INSERT INTO users (id, name, email, password_hash) VALUES (:user, 'Mail tester', :email, 'fixture')",
            "INSERT INTO organizations (id, name, currency) VALUES (:org, 'Mail fixture', 'USD')",
            "INSERT INTO invitations (id, organization_id, email, role, token_hash, expires_at) VALUES (:invitation, :org, :email, 'sales_staff', :digest, now() + interval '7 days')",
            "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (:user, :digest, now() + interval '1 hour')",
        ):
            db.execute(text(query), params)
    monkeypatch.setattr(worker, "engine", lambda: database)
    monkeypatch.setenv("MAIL_TRANSPORT", "brevo")
    monkeypatch.setenv("BREVO_API_KEY", "private-provider-key")
    monkeypatch.setenv("MAIL_FROM", "sender@example.com")
    delivery = MagicMock()
    delivery.return_value.__enter__.return_value.status = 201
    monkeypatch.setattr(worker, "urlopen", delivery)

    def enqueue(kind):
        payload = {"link": "https://app.example.com/private-action-token"}
        if kind == "invitation":
            payload["invitation_id"] = str(invitation)
        else:
            payload.update(user_id=str(user), digest=digest)
        return add(payload, kind=kind)

    yield database, enqueue, delivery, params
    with database.begin() as db:
        db.execute(text("DELETE FROM invitations WHERE id = :invitation"), params)
        db.execute(text("DELETE FROM organizations WHERE id = :org"), params)
        db.execute(text("DELETE FROM users WHERE id = :user"), params)


@pytest.mark.parametrize("kind", ["invitation", "password_reset"])
def test_brevo_email_job_retries_then_completes_once(email_job, kind, caplog):
    database, enqueue, delivery, _ = email_job
    identifier = enqueue(kind)
    delivery.side_effect = HTTPError(
        "https://api.brevo.com/v3/smtp/email", 429, "private-provider-details", {}, None
    )
    assert not jobs.execute(identifier)
    with database.begin() as db:
        row = db.execute(
            text(
                "SELECT status, attempts, payload FROM background_jobs WHERE id = :id"
            ),
            {"id": identifier},
        ).one()
        assert row.status == "pending" and row.attempts == 1 and row.payload
        db.execute(
            text("UPDATE background_jobs SET available_at = now() WHERE id = :id"),
            {"id": identifier},
        )
    delivery.side_effect = None
    assert jobs.execute(identifier)
    assert jobs.execute(identifier)
    assert delivery.call_count == 2
    with database.connect() as db:
        assert db.execute(
            text(
                "SELECT status, attempts, payload FROM background_jobs WHERE id = :id"
            ),
            {"id": identifier},
        ).one() == ("completed", 2, None)
    assert "private-" not in caplog.text


@pytest.mark.parametrize(
    "kind, query",
    [
        (
            "invitation",
            "UPDATE invitations SET expires_at = now() - interval '1 second' WHERE id = :invitation",
        ),
        (
            "invitation",
            "UPDATE invitations SET accepted_at = now() WHERE id = :invitation",
        ),
        (
            "invitation",
            "UPDATE invitations SET revoked_at = now() WHERE id = :invitation",
        ),
        ("invitation", "UPDATE organizations SET status = 'inactive' WHERE id = :org"),
        (
            "password_reset",
            "UPDATE password_reset_tokens SET expires_at = now() - interval '1 second' WHERE token_hash = :digest",
        ),
        (
            "password_reset",
            "UPDATE password_reset_tokens SET used_at = now() WHERE token_hash = :digest",
        ),
        ("password_reset", "UPDATE users SET status = 'inactive' WHERE id = :user"),
    ],
)
def test_ineligible_email_jobs_never_contact_brevo(email_job, kind, query):
    database, enqueue, delivery, params = email_job
    identifier = enqueue(kind)
    with database.begin() as db:
        db.execute(text(query), params)
    assert jobs.execute(identifier)
    delivery.assert_not_called()


def test_job_is_atomic_and_private(durable):
    database, add = durable
    identifier = add({"link": "private-one-time-token"})
    with database.connect() as db:
        payload = db.scalar(
            text("SELECT payload FROM background_jobs WHERE id = :id"),
            {"id": identifier},
        )
    assert "private-one-time-token" not in payload
    assert b"private-one-time-token" in Fernet(
        os.environ["JOB_ENCRYPTION_KEY"].encode()
    ).decrypt(payload.encode())
    other = None
    with pytest.raises(ValueError):
        with database.begin() as db:
            other = jobs.enqueue(db, "exports", {})
            raise ValueError("Business transaction fails")
    with database.connect() as db:
        assert (
            db.scalar(
                text("SELECT count(*) FROM background_jobs WHERE id = :id"),
                {"id": other},
            )
            == 0
        )


def test_retry_limit_expiry_and_payload_erasure(durable, monkeypatch):
    database, add = durable
    identifier = add()
    monkeypatch.setattr(
        worker,
        "process_report_exports",
        lambda: (_ for _ in ()).throw(OSError("private-provider-details")),
    )
    for attempt in range(4):
        with database.begin() as db:
            db.execute(
                text("UPDATE background_jobs SET available_at = now() WHERE id = :id"),
                {"id": identifier},
            )
        assert jobs.execute(identifier) == (attempt == 3)
    with database.connect() as db:
        row = db.execute(
            text(
                "SELECT status, attempts, payload FROM background_jobs WHERE id = :id"
            ),
            {"id": identifier},
        ).one()
        assert row == ("failed", 4, None)
    expired = add(lifetime=-1)
    assert jobs.execute(expired)
    with database.connect() as db:
        assert (
            db.scalar(
                text("SELECT status FROM background_jobs WHERE id = :id"),
                {"id": expired},
            )
            == "expired"
        )


def test_concurrent_and_replayed_callback_runs_once(durable, monkeypatch):
    _, add = durable
    identifier = add()
    entered, release = Event(), Event()
    calls = []

    def operation():
        calls.append(1)
        entered.set()
        assert release.wait(5)

    monkeypatch.setattr(worker, "process_report_exports", operation)
    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(jobs.execute, identifier)
        assert entered.wait(5)
        try:
            assert not jobs.execute(identifier)
        finally:
            release.set()
        assert first.result()
    assert jobs.execute(identifier)
    assert calls == [1]


def test_publish_failure_preserves_job(durable, monkeypatch):
    database, add = durable
    identifier = add()
    monkeypatch.setenv("JOB_TRANSPORT", "qstash")
    monkeypatch.setenv("JOB_CALLBACK_ORIGIN", "https://api.example.com")
    monkeypatch.setenv("QSTASH_TOKEN", "test-token")
    monkeypatch.setattr(
        jobs, "urlopen", lambda *args, **kwargs: (_ for _ in ()).throw(OSError())
    )
    jobs.dispatch_due()
    with database.connect() as db:
        assert db.execute(
            text("SELECT status, published_at FROM background_jobs WHERE id = :id"),
            {"id": identifier},
        ).one() == ("pending", None)


def signature(body, url, key, expired=False):
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "iss": "Upstash",
            "sub": url,
            "nbf": now - timedelta(seconds=60),
            "exp": now + timedelta(seconds=-1 if expired else 60),
            "body": base64.urlsafe_b64encode(hashlib.sha256(body.encode()).digest())
            .decode()
            .rstrip("="),
        },
        key,
        algorithm="HS256",
    )


@pytest.mark.parametrize("signing_key", ["current", "next"])
def test_signed_callbacks_bind_raw_body_destination_and_expiry(
    monkeypatch, signing_key
):
    keys = {"current": "current-key-" * 4, "next": "next-key-" * 5}
    monkeypatch.setenv("JOB_TRANSPORT", "qstash")
    monkeypatch.setenv("JOB_CALLBACK_ORIGIN", "https://api.example.com")
    for name, value in keys.items():
        monkeypatch.setenv(f"QSTASH_{name.upper()}_SIGNING_KEY", value)
    calls = []
    monkeypatch.setattr(
        jobs, "execute", lambda identifier: calls.append(identifier) or True
    )
    path = "/api/v1/jobs/" + str(uuid4())
    url = "https://api.example.com" + path
    with TestClient(app) as client:
        for body, target, expired, actual in [
            ("{}", url, False, "{}"),
            ("{}", url, False, '{"tampered":1}'),
            ("{}", url + "/other", False, "{}"),
            ("{}", url, True, "{}"),
        ]:
            token = signature(body, target, keys[signing_key], expired)
            response = client.post(
                path, content=actual, headers={"Upstash-Signature": token}
            )
            assert response.status_code == (
                204 if actual == body and target == url and not expired else 401
            )
        assert client.post(path, content="{}").status_code == 401
    assert len(calls) == 1


def test_job_endpoints_disabled_locally(monkeypatch):
    monkeypatch.setenv("JOB_TRANSPORT", "local")
    with TestClient(app) as client:
        assert client.post("/api/v1/jobs/maintenance").status_code == 404
