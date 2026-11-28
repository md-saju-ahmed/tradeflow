import os
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from typing import Annotated
from uuid import UUID, uuid4

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from kombu.exceptions import OperationalError
from pydantic import BaseModel, EmailStr, Field, StringConstraints
from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy import Connection, text
from sqlalchemy.engine import RowMapping

from app.db import engine, transaction
from app.errors import ApiError
from app.worker import send_password_reset

router = APIRouter(
    prefix="/api/v1",
    responses={422: {"model": ApiError, "description": "Request validation failed"}},
)
Database = Annotated[Connection, Depends(transaction, scope="function")]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Password = Annotated[str, Field(min_length=12, max_length=128)]
COOKIE = "tradeflow_session"
SESSION_TTL = timedelta(days=7)
hasher = PasswordHasher()
dummy_hash = hasher.hash(token_urlsafe())


class Credentials(BaseModel):
    email: EmailStr
    password: Annotated[str, Field(min_length=1, max_length=128)]


class Registration(Credentials):
    name: Name
    password: Password


def require_origin(request: Request) -> None:
    expected = os.getenv("WEB_ORIGIN", "http://localhost:3000")
    if request.headers.get("origin") != expected:
        raise HTTPException(403, "Request origin is not allowed.")


Mutation = Depends(require_origin)


def token_hash(token: str) -> str:
    return sha256(token.encode()).hexdigest()


def limit(request: Request, operation: str, email: str) -> None:
    window = 600
    peer = request.client.host if request.client else "unknown"
    try:
        with Redis.from_url(
            os.environ["REDIS_URL"], socket_timeout=2, socket_connect_timeout=2
        ) as client:
            with client.pipeline() as batch:
                peer_key = f"identity:{operation}:peer:{token_hash(peer)}"
                account_key = f"identity:{operation}:account:{token_hash(email)}"
                for key in (peer_key, account_key):
                    batch.incr(key)
                    batch.expire(key, window, nx=True)
                peer_attempts, _, account_attempts, _ = batch.execute()
    except RedisError as exc:
        raise HTTPException(503, "Please try again shortly.") from exc
    if peer_attempts > 120 or account_attempts > 10:
        raise HTTPException(429, "Too many attempts. Try again later.")


def verify_password(encoded: str, password: str) -> bool:
    try:
        return hasher.verify(encoded, password)
    except VerifyMismatchError:
        return False


def issue_session(
    db: Connection,
    response: Response,
    user_id: UUID,
    organization_id: UUID | None = None,
) -> None:
    token = token_urlsafe(32)
    db.execute(
        text(
            "INSERT INTO sessions (token_hash, user_id, active_organization_id, expires_at) VALUES (:hash, :user, :org, :expiry)"
        ),
        {
            "hash": token_hash(token),
            "user": user_id,
            "org": organization_id,
            "expiry": datetime.now(UTC) + SESSION_TTL,
        },
    )
    response.set_cookie(
        COOKIE,
        token,
        max_age=int(SESSION_TTL.total_seconds()),
        httponly=True,
        secure=os.getenv("SESSION_COOKIE_SECURE", "true") != "false",
        samesite="lax",
    )


def principal(request: Request, db: Database) -> RowMapping:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "Sign in to continue.")
    user = (
        db.execute(
            text("""
            SELECT u.id, u.name, u.email, s.token_hash, o.id AS organization_id,
                   CASE WHEN o.id IS NOT NULL THEN m.role END AS role,
                   o.name AS organization_name, o.currency AS organization_currency
            FROM sessions s JOIN users u ON u.id = s.user_id
            LEFT JOIN memberships m ON m.organization_id = s.active_organization_id
                AND m.user_id = u.id AND m.status = 'active'
            LEFT JOIN organizations o ON o.id = m.organization_id AND o.status = 'active'
            WHERE s.token_hash = :hash AND s.expires_at > now() AND u.status = 'active'
        """),
            {"hash": token_hash(token)},
        )
        .mappings()
        .one_or_none()
    )
    if user is None:
        raise HTTPException(401, "Sign in to continue.")
    return user


Principal = Annotated[RowMapping, Depends(principal)]


@router.post("/auth/register", status_code=201, dependencies=[Mutation])
def register(
    data: Registration, request: Request, response: Response, db: Database
) -> dict:
    email = data.email.lower()
    limit(request, "register", email)
    user_id = db.execute(
        text("""
            INSERT INTO users (id, name, email, password_hash)
            VALUES (:id, :name, :email, :password) ON CONFLICT (email) DO NOTHING
            RETURNING id
        """),
        {
            "id": uuid4(),
            "name": data.name,
            "email": email,
            "password": hasher.hash(data.password),
        },
    ).scalar_one_or_none()
    if user_id is None:
        raise HTTPException(409, "Unable to create the account with these details.")
    issue_session(db, response, user_id)
    return {"organization_name": None}


@router.post("/auth/login", dependencies=[Mutation])
def login(
    data: Credentials, request: Request, response: Response, db: Database
) -> dict:
    email = data.email.lower()
    limit(request, "login", email)
    user = (
        db.execute(
            text(
                "SELECT id, password_hash FROM users WHERE email = :email AND status = 'active' FOR UPDATE"
            ),
            {"email": email},
        )
        .mappings()
        .one_or_none()
    )
    valid = verify_password(
        user["password_hash"] if user else dummy_hash, data.password
    )
    if user is None or not valid:
        raise HTTPException(401, "Incorrect email or password.")
    organization = (
        db.execute(
            text("""
            SELECT o.id, o.name FROM memberships m JOIN organizations o ON m.organization_id = o.id
            WHERE m.user_id = :user AND m.status = 'active' AND o.status = 'active'
            ORDER BY m.created_at, o.id LIMIT 1
        """),
            {"user": user["id"]},
        )
        .mappings()
        .one_or_none()
    )
    issue_session(
        db, response, user["id"], organization["id"] if organization else None
    )
    return {"organization_name": organization["name"] if organization else None}


@router.post("/auth/logout", status_code=204, dependencies=[Mutation])
def logout(response: Response, db: Database, user: Principal) -> None:
    db.execute(
        text("DELETE FROM sessions WHERE token_hash = :hash"),
        {"hash": user["token_hash"]},
    )
    response.delete_cookie(COOKIE)


@router.get("/auth/me")
def account(response: Response, user: Principal) -> dict:
    response.headers["Cache-Control"] = "no-store"
    return {
        key: user[key]
        for key in (
            "name",
            "email",
            "role",
            "organization_id",
            "organization_name",
            "organization_currency",
        )
    }


class OrganizationInput(BaseModel):
    name: Name
    currency: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")]


@router.post("/organizations", status_code=201, dependencies=[Mutation])
def onboard(data: OrganizationInput, db: Database, user: Principal) -> dict:
    db.execute(
        text("SELECT id FROM users WHERE id = :user FOR UPDATE"), {"user": user["id"]}
    )
    existing = db.execute(
        text(
            "SELECT 1 FROM memberships WHERE user_id = :user AND status = 'active' LIMIT 1"
        ),
        {"user": user["id"]},
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(409, "This account already belongs to an organization.")
    values = {
        "org": uuid4(),
        "membership": uuid4(),
        "user": user["id"],
        "name": data.name,
        "currency": data.currency,
        "hash": user["token_hash"],
        "audit": uuid4(),
    }
    db.execute(
        text(
            "INSERT INTO organizations (id, name, currency) VALUES (:org, :name, :currency)"
        ),
        values,
    )
    db.execute(
        text("""
        INSERT INTO memberships (id, organization_id, user_id, role)
        VALUES (:membership, :org, :user, 'owner')
    """),
        values,
    )
    selected = db.execute(
        text(
            "UPDATE sessions SET active_organization_id = :org WHERE token_hash = :hash AND expires_at > now()"
        ),
        values,
    )
    if selected.rowcount != 1:
        raise HTTPException(401, "Sign in to continue.")
    db.execute(
        text("""
        INSERT INTO audit_logs (id, organization_id, actor_id, action, entity_type, entity_id)
        VALUES (:audit, :org, :user, 'organization.created', 'organization', :org)
    """),
        values,
    )
    return {"organization_name": data.name, "role": "owner"}


class ResetRequest(BaseModel):
    email: EmailStr


class ResetPassword(BaseModel):
    token: Annotated[
        str,
        StringConstraints(min_length=43, max_length=43, pattern=r"^[A-Za-z0-9_-]+$"),
    ]
    password: Password


@router.post("/auth/forgot-password", status_code=202, dependencies=[Mutation])
def forgot_password(data: ResetRequest, request: Request) -> dict:
    email = data.email.lower()
    limit(request, "reset", email)
    token = token_urlsafe(32)
    digest = token_hash(token)
    with engine().begin() as db:
        user_id = db.execute(
            text("SELECT id FROM users WHERE email = :email AND status = 'active'"),
            {"email": email},
        ).scalar_one_or_none()
        if user_id:
            db.execute(
                text("""
                INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
                VALUES (:hash, :user, now() + interval '1 hour')
            """),
                {"hash": digest, "user": user_id},
            )
    if user_id:
        link = (
            f"{os.getenv('WEB_ORIGIN', 'http://localhost:3000')}/reset-password/{token}"
        )
        try:
            send_password_reset.apply_async(
                args=(str(user_id), digest, link),
                argsrepr="(<redacted>)",
                expires=3600,
                retry=False,
            )
        except OperationalError:
            # Keep responses identical for associated and unassociated email addresses.
            import logging

            logging.getLogger(__name__).error("Could not queue a password reset email")
    return {
        "message": "If the account exists, a password reset email will arrive shortly."
    }


def replace_password(db: Connection, user_id: UUID, password: str) -> None:
    values = {"user": user_id, "password": hasher.hash(password)}
    db.execute(
        text(
            "UPDATE users SET password_hash = :password, updated_at = now() WHERE id = :user"
        ),
        values,
    )
    db.execute(text("DELETE FROM sessions WHERE user_id = :user"), values)
    db.execute(
        text(
            "UPDATE password_reset_tokens SET used_at = now() WHERE user_id = :user AND used_at IS NULL"
        ),
        values,
    )


@router.post("/auth/reset-password", status_code=204, dependencies=[Mutation])
def reset_password(data: ResetPassword, response: Response, db: Database) -> None:
    digest = token_hash(data.token)
    user_id = db.execute(
        text("""
        SELECT u.id FROM users u JOIN password_reset_tokens t ON t.user_id = u.id
        WHERE t.token_hash = :hash AND u.status = 'active' FOR UPDATE OF u
    """),
        {"hash": digest},
    ).scalar_one_or_none()
    redeemable = db.execute(
        text("""
        SELECT 1 FROM password_reset_tokens WHERE token_hash = :hash
        AND used_at IS NULL AND expires_at > now()
    """),
        {"hash": digest},
    ).scalar_one_or_none()
    if not user_id or not redeemable:
        raise HTTPException(400, "This reset link is invalid or has expired.")
    replace_password(db, user_id, data.password)
    response.delete_cookie(COOKIE)


class AccountInput(BaseModel):
    name: Name


class PasswordChange(BaseModel):
    current_password: Annotated[str, Field(min_length=1, max_length=128)]
    password: Password


@router.patch("/auth/me", dependencies=[Mutation])
def update_account(data: AccountInput, db: Database, user: Principal) -> dict:
    db.execute(
        text("UPDATE users SET name = :name, updated_at = now() WHERE id = :user"),
        {"name": data.name, "user": user["id"]},
    )
    return {"name": data.name}


@router.post("/auth/change-password", status_code=204, dependencies=[Mutation])
def change_password(
    data: PasswordChange, response: Response, db: Database, user: Principal
) -> None:
    encoded = db.execute(
        text("SELECT password_hash FROM users WHERE id = :user FOR UPDATE"),
        {"user": user["id"]},
    ).scalar_one()
    if not verify_password(encoded, data.current_password):
        raise HTTPException(400, "Current password is incorrect.")
    replace_password(db, user["id"], data.password)
    response.delete_cookie(COOKIE)
