import os
from secrets import token_urlsafe
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Query, Request, Response
from kombu.exceptions import OperationalError
from pydantic import BaseModel, EmailStr, StringConstraints
from sqlalchemy import Connection, text

from app.access import ActiveTenant, Permission, Role, permits_invitation
from app.db import engine
from app.identity import Database, Mutation, Principal, limit, token_hash
from app.worker import send_invitation

router = APIRouter(prefix="/api/v1")
InvitationToken = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{43}$")]
Offset = Annotated[int, Query(ge=0)]
PAGE_SIZE = 25
PENDING = "accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()"


class InvitationInput(BaseModel):
    email: EmailStr
    role: Role


class TokenInput(BaseModel):
    token: InvitationToken


def audit(db: Connection, org: UUID, user: UUID, action: str, invitation: UUID) -> None:
    db.execute(
        text("""
            INSERT INTO audit_logs (id, organization_id, actor_id, action, entity_type, entity_id)
            VALUES (:id, :org, :actor, :action, 'invitation', :invitation)
        """),
        {
            "id": uuid4(),
            "org": org,
            "actor": user,
            "action": action,
            "invitation": invitation,
        },
    )


@router.get("/members")
def list_members(tenant: ActiveTenant, db: Database, offset: Offset = 0) -> dict:
    tenant.require(Permission.VIEW_TEAM)
    members = (
        db.execute(
            text("""
            SELECT m.id, u.name, u.email, m.role, m.status
            FROM memberships m JOIN users u ON u.id = m.user_id
            WHERE m.organization_id = :org
            ORDER BY lower(u.name), m.id LIMIT :limit OFFSET :offset
        """),
            {"org": tenant.organization_id, "limit": PAGE_SIZE + 1, "offset": offset},
        )
        .mappings()
        .all()
    )
    return {
        "items": [dict(row) for row in members[:PAGE_SIZE]],
        "has_more": len(members) > PAGE_SIZE,
    }


@router.get("/invitations")
def list_invitations(tenant: ActiveTenant, db: Database, offset: Offset = 0) -> dict:
    tenant.require(Permission.MANAGE_INVITATIONS)
    rows = (
        db.execute(
            text(f"""
            SELECT id, email, role, expires_at FROM invitations
            WHERE organization_id = :org AND {PENDING}
            AND (:owner OR role IN ('sales_staff', 'warehouse_staff'))
            ORDER BY created_at DESC, id LIMIT :limit OFFSET :offset
        """),
            {
                "org": tenant.organization_id,
                "owner": tenant.role == Role.OWNER,
                "limit": PAGE_SIZE + 1,
                "offset": offset,
            },
        )
        .mappings()
        .all()
    )
    return {
        "items": [dict(row) for row in rows[:PAGE_SIZE]],
        "has_more": len(rows) > PAGE_SIZE,
    }


@router.post("/invitations", status_code=201, dependencies=[Mutation])
def create_invitation(
    data: InvitationInput, request: Request, tenant: ActiveTenant, user: Principal
) -> dict:
    if not permits_invitation(tenant.role, data.role):
        raise HTTPException(403, "Your role cannot invite a member with this role.")
    email = data.email.lower()
    limit(request, "invitation", email)
    invitation, token = uuid4(), token_urlsafe(32)
    with engine().begin() as db:
        db.execute(
            text("""
                INSERT INTO invitations (id, organization_id, email, role, token_hash, expires_at)
                VALUES (:id, :org, :email, :role, :hash, now() + interval '7 days')
            """),
            {
                "id": invitation,
                "org": tenant.organization_id,
                "email": email,
                "role": data.role.value,
                "hash": token_hash(token),
            },
        )
        audit(db, tenant.organization_id, user["id"], "invitation.created", invitation)
    link = f"{os.getenv('WEB_ORIGIN', 'http://localhost:3000')}/invite/{token}"
    try:
        send_invitation.apply_async(
            args=(str(invitation), link),
            argsrepr="(<redacted>)",
            expires=604800,
            retry=False,
        )
    except OperationalError as exc:
        raise HTTPException(
            503,
            "The invitation was saved, but delivery could not be queued. Revoke it before retrying.",
        ) from exc
    return {"id": invitation}


@router.post("/invitations/preview")
def preview_invitation(data: TokenInput, db: Database, response: Response) -> dict:
    row = (
        db.execute(
            text(f"""
            SELECT o.name AS organization_name, i.role
            FROM invitations i JOIN organizations o ON i.organization_id = o.id
            WHERE i.token_hash = :hash AND {PENDING} AND o.status = 'active'
        """),
            {"hash": token_hash(data.token)},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(
            404, "This invitation is invalid, expired, or already used."
        )
    response.headers["Cache-Control"] = "no-store"
    return dict(row)


@router.post("/invitations/accept", status_code=204, dependencies=[Mutation])
def accept_invitation(data: TokenInput, user: Principal, db: Database) -> None:
    invitation = (
        db.execute(
            text(f"""
            SELECT i.id, i.organization_id, i.email, i.role
            FROM invitations i JOIN organizations o ON i.organization_id = o.id
            WHERE i.token_hash = :hash AND {PENDING} AND o.status = 'active'
            FOR UPDATE OF i
        """),
            {"hash": token_hash(data.token)},
        )
        .mappings()
        .one_or_none()
    )
    if invitation is None:
        raise HTTPException(
            404, "This invitation is invalid, expired, or already used."
        )
    if invitation["email"] != user["email"]:
        raise HTTPException(
            403, "Sign in with the email address that received this invitation."
        )
    org = invitation["organization_id"]
    membership = db.execute(
        text("""
            INSERT INTO memberships (id, organization_id, user_id, role)
            VALUES (:id, :org, :user, :role)
            ON CONFLICT (organization_id, user_id) DO NOTHING RETURNING id
        """),
        {"id": uuid4(), "org": org, "user": user["id"], "role": invitation["role"]},
    ).scalar_one_or_none()
    if membership is None:
        raise HTTPException(
            409, "This account already has a membership in this organization."
        )
    changed = db.execute(
        text(
            "UPDATE sessions SET active_organization_id = :org WHERE token_hash = :hash AND expires_at > now()"
        ),
        {"org": org, "hash": user["token_hash"]},
    )
    if changed.rowcount != 1:
        raise HTTPException(401, "Sign in to continue.")
    db.execute(
        text("UPDATE invitations SET accepted_at = now() WHERE id = :id"),
        {"id": invitation["id"]},
    )
    audit(db, org, user["id"], "invitation.accepted", invitation["id"])


@router.delete("/invitations/{invitation_id}", status_code=204, dependencies=[Mutation])
def revoke_invitation(
    invitation_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> None:
    tenant.require(Permission.MANAGE_INVITATIONS)
    values = {"id": invitation_id, "org": tenant.organization_id}
    role = db.execute(
        text(
            f"SELECT role FROM invitations WHERE id = :id AND organization_id = :org AND {PENDING} FOR UPDATE"
        ),
        values,
    ).scalar_one_or_none()
    if role is None:
        raise HTTPException(404, "Pending invitation not found.")
    if not permits_invitation(tenant.role, Role(role)):
        raise HTTPException(403, "Your role cannot revoke this invitation.")
    db.execute(
        text(
            "UPDATE invitations SET revoked_at = now() WHERE id = :id AND organization_id = :org"
        ),
        values,
    )
    audit(db, tenant.organization_id, user["id"], "invitation.revoked", invitation_id)
