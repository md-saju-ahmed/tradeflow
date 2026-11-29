from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import HTTPException, Query
from sqlalchemy import text

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.schemas.contacts import ContactInput
from app.services.identity import Database, Principal

PAGE_SIZE = 25

Kind = Literal["suppliers", "customers"]


def list_contacts(
    kind: Kind,
    permission: Permission,
    tenant: ActiveTenant,
    db: Database,
    q: Annotated[str, Query(max_length=120)] = "",
    status: Literal["active", "archived", "all"] = "active",
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    tenant.require(permission)
    escaped = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    rows = (
        db.execute(
            text(f"""
            SELECT id, name, contact_person, email, phone, status
            FROM {kind} WHERE organization_id = :org
              AND (:status = 'all' OR status = :status)
              AND (name ILIKE :search OR contact_person ILIKE :search
                   OR email ILIKE :search OR phone ILIKE :search)
            ORDER BY lower(name), id LIMIT :limit OFFSET :offset
        """),
            {
                "org": tenant.organization_id,
                "status": status,
                "search": f"%{escaped}%",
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


def contact_detail(
    kind: Kind,
    permission: Permission,
    contact_id: UUID,
    tenant: ActiveTenant,
    db: Database,
) -> dict:
    tenant.require(permission)
    row = (
        db.execute(
            text(f"""
            SELECT id, name, contact_person, email, phone, address, notes, status
            FROM {kind} WHERE id = :id AND organization_id = :org
        """),
            {"id": contact_id, "org": tenant.organization_id},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Contact not found.")
    return dict(row)


def create_contact(
    kind: Kind,
    permission: Permission,
    data: ContactInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> dict:
    tenant.require(permission)
    contact_id = uuid4()
    db.execute(
        text(f"""
            INSERT INTO {kind} (id, organization_id, name, contact_person, email, phone, address, notes)
            VALUES (:id, :org, :name, :contact_person, :email, :phone, :address, :notes)
        """),
        {"id": contact_id, "org": tenant.organization_id, **data.model_dump()},
    )
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        f"{kind[:-1]}.created",
        kind[:-1],
        contact_id,
    )
    return {"id": contact_id}


def lock_active_contact(
    kind: Kind,
    permission: Permission,
    contact_id: UUID,
    tenant: ActiveTenant,
    db: Database,
) -> None:
    status = db.execute(
        text(
            f"SELECT status FROM {kind} WHERE id = :id AND organization_id = :org FOR UPDATE"
        ),
        {"id": contact_id, "org": tenant.organization_id},
    ).scalar_one_or_none()
    if status is None:
        raise HTTPException(404, "Contact not found.")
    if status == "archived":
        raise HTTPException(409, "Archived contacts are read-only.")


def update_contact(
    kind: Kind,
    permission: Permission,
    contact_id: UUID,
    data: ContactInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    tenant.require(permission)
    lock_active_contact(kind, permission, contact_id, tenant, db)
    db.execute(
        text(f"""
            UPDATE {kind} SET name = :name, contact_person = :contact_person, email = :email,
                phone = :phone, address = :address, notes = :notes, updated_at = now()
            WHERE id = :id AND organization_id = :org
        """),
        {"id": contact_id, "org": tenant.organization_id, **data.model_dump()},
    )
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        f"{kind[:-1]}.updated",
        kind[:-1],
        contact_id,
    )


def archive_contact(
    kind: Kind,
    permission: Permission,
    contact_id: UUID,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    tenant.require(permission)
    lock_active_contact(kind, permission, contact_id, tenant, db)
    db.execute(
        text(
            f"UPDATE {kind} SET status = 'archived', updated_at = now() WHERE id = :id AND organization_id = :org"
        ),
        {"id": contact_id, "org": tenant.organization_id},
    )
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        f"{kind[:-1]}.archived",
        kind[:-1],
        contact_id,
    )
