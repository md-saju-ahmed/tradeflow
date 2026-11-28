from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, EmailStr, StringConstraints
from sqlalchemy import text

from app.access import ActiveTenant, Permission
from app.audit import record_audit
from app.identity import Database, Mutation, Name, Principal

PAGE_SIZE = 25
Kind = Literal["suppliers", "customers"]
ContactText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]


class ContactInput(BaseModel):
    name: Name
    contact_person: ContactText = ""
    email: EmailStr | None = None
    phone: ContactText = ""
    address: LongText = ""
    notes: LongText = ""


def contact_routes(kind: Kind, permission: Permission) -> APIRouter:
    router = APIRouter(prefix=f"/api/v1/{kind}", tags=[kind])
    entity = kind[:-1]

    @router.get("")
    def list_contacts(
        tenant: ActiveTenant,
        db: Database,
        q: Annotated[str, Query(max_length=120)] = "",
        status: Literal["active", "archived", "all"] = "active",
        offset: Annotated[int, Query(ge=0)] = 0,
    ) -> dict:
        tenant.require(permission)
        escaped = (
            q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        )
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

    @router.get("/{contact_id}")
    def contact_detail(contact_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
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

    @router.post("", status_code=201, dependencies=[Mutation])
    def create_contact(
        data: ContactInput, tenant: ActiveTenant, user: Principal, db: Database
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
            f"{entity}.created",
            entity,
            contact_id,
        )
        return {"id": contact_id}

    def lock_active_contact(
        contact_id: UUID, tenant: ActiveTenant, db: Database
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

    @router.put("/{contact_id}", status_code=204, dependencies=[Mutation])
    def update_contact(
        contact_id: UUID,
        data: ContactInput,
        tenant: ActiveTenant,
        user: Principal,
        db: Database,
    ) -> None:
        tenant.require(permission)
        lock_active_contact(contact_id, tenant, db)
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
            f"{entity}.updated",
            entity,
            contact_id,
        )

    @router.post("/{contact_id}/archive", status_code=204, dependencies=[Mutation])
    def archive_contact(
        contact_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
    ) -> None:
        tenant.require(permission)
        lock_active_contact(contact_id, tenant, db)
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
            f"{entity}.archived",
            entity,
            contact_id,
        )

    return router


suppliers_router = contact_routes("suppliers", Permission.MANAGE_CATALOG)
customers_router = contact_routes("customers", Permission.MANAGE_SALES)
