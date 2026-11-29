from uuid import UUID

from fastapi import HTTPException, Response
from sqlalchemy import Uuid, bindparam, text

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.schemas.organizations import (
    OrganizationChoice,
    OrganizationProfile,
    OrganizationUpdate,
    SwitchOrganization,
)
from app.services.identity import Database, Principal

HAS_ORDERS = """
    EXISTS (SELECT 1 FROM purchase_orders WHERE organization_id = :id)
    OR EXISTS (SELECT 1 FROM sales_orders WHERE organization_id = :id)
"""


def organization_choices(
    user: Principal, db: Database, response: Response
) -> list[OrganizationChoice]:
    rows = db.execute(
        text("""
            SELECT o.id, o.name, m.role FROM memberships m
            JOIN organizations o ON o.id = m.organization_id
            WHERE m.user_id = :user AND m.status = 'active' AND o.status = 'active'
            ORDER BY lower(o.name), o.id
        """),
        {"user": user["id"]},
    ).mappings()
    response.headers["Cache-Control"] = "no-store"
    return [OrganizationChoice.model_validate(row) for row in rows]


def switch_organization(
    data: SwitchOrganization, user: Principal, db: Database
) -> None:
    values = {
        "org": data.organization_id,
        "user": user["id"],
        "hash": user["token_hash"],
    }
    organization = db.execute(
        text(
            "SELECT id FROM organizations WHERE id = :org AND status = 'active' FOR SHARE"
        ),
        values,
    ).scalar_one_or_none()
    if organization is None:
        raise HTTPException(404, "Organization not found.")
    membership = db.execute(
        text("""
            SELECT id FROM memberships
            WHERE organization_id = :org AND user_id = :user AND status = 'active'
        """),
        values,
    ).scalar_one_or_none()
    if membership is None:
        raise HTTPException(404, "Organization not found.")
    session = (
        db.execute(
            text(
                "SELECT token_hash, active_organization_id FROM sessions WHERE token_hash = :hash AND expires_at > now() FOR UPDATE"
            ),
            values,
        )
        .mappings()
        .one_or_none()
    )
    if session is None:
        raise HTTPException(401, "Sign in to continue.")
    if session["active_organization_id"] == data.organization_id:
        return
    db.execute(
        text(
            "UPDATE sessions SET active_organization_id = :org WHERE token_hash = :hash"
        ),
        values,
    )
    record_audit(
        db,
        data.organization_id,
        user["id"],
        "organization.switched",
        "organization",
        data.organization_id,
    )


def organization_profile(
    organization_id: UUID, tenant: ActiveTenant, db: Database, response: Response
) -> OrganizationProfile:
    if organization_id != tenant.organization_id:
        raise HTTPException(404, "Organization not found.")
    tenant.require(Permission.MANAGE_ORGANIZATION)
    profile = (
        db.execute(
            text(f"""
            SELECT name, currency, address, email, phone, ({HAS_ORDERS}) AS currency_locked
            FROM organizations WHERE id = :id AND status = 'active'
        """).bindparams(bindparam("id", type_=Uuid())),
            {"id": tenant.organization_id},
        )
        .mappings()
        .one_or_none()
    )
    if profile is None:
        raise HTTPException(404, "Organization not found.")
    response.headers["Cache-Control"] = "no-store"
    return OrganizationProfile.model_validate(profile)


def update_organization(
    organization_id: UUID,
    data: OrganizationUpdate,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    if organization_id != tenant.organization_id:
        raise HTTPException(404, "Organization not found.")
    tenant.require(Permission.MANAGE_ORGANIZATION)
    params = {"id": organization_id}
    # Order creation acquires this same row lock before reading the currency.
    existing = (
        db.execute(
            text("""
            SELECT name, currency, address, email, phone
            FROM organizations WHERE id = :id AND status = 'active' FOR NO KEY UPDATE
        """),
            params,
        )
        .mappings()
        .one_or_none()
    )
    if existing is None:
        raise HTTPException(404, "Organization not found.")
    if (
        existing["currency"] != data.currency
        and db.execute(
            text(f"SELECT {HAS_ORDERS}"),
            params,
        ).scalar_one()
    ):
        raise HTTPException(
            409, "Currency cannot change after the first purchase or sales order."
        )
    values = data.model_dump()
    changed = [name for name, value in values.items() if existing[name] != value]
    if not changed:
        return
    db.execute(
        text("""
            UPDATE organizations SET name = :name, currency = :currency, address = :address,
                email = :email, phone = :phone, updated_at = now()
            WHERE id = :id
        """),
        {**params, **values},
    )
    record_audit(
        db,
        organization_id,
        user["id"],
        "organization.updated",
        "organization",
        organization_id,
        {"changed_fields": ", ".join(changed)},
    )
