from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query

from app.access import ActiveTenant, Permission
from app.identity import Database, Mutation, Principal
from app.schemas.contacts import ContactInput as ContactInput
from app.schemas.contacts import ContactText as ContactText
from app.schemas.contacts import LongText as LongText
from app.services import contacts as service
from app.services.contacts import PAGE_SIZE as PAGE_SIZE
from app.services.contacts import Kind as Kind


def contact_routes(kind: Kind, permission: Permission) -> APIRouter:
    router = APIRouter(prefix=f"/api/v1/{kind}", tags=[kind])

    @router.get("")
    def list_contacts(
        tenant: ActiveTenant,
        db: Database,
        q: Annotated[str, Query(max_length=120)] = "",
        status: Literal["active", "archived", "all"] = "active",
        offset: Annotated[int, Query(ge=0)] = 0,
    ) -> dict:
        return service.list_contacts(kind, permission, tenant, db, q, status, offset)

    @router.get("/{contact_id}")
    def contact_detail(contact_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
        return service.contact_detail(kind, permission, contact_id, tenant, db)

    @router.post("", status_code=201, dependencies=[Mutation])
    def create_contact(
        data: ContactInput, tenant: ActiveTenant, user: Principal, db: Database
    ) -> dict:
        return service.create_contact(kind, permission, data, tenant, user, db)

    def lock_active_contact(
        contact_id: UUID, tenant: ActiveTenant, db: Database
    ) -> None:
        return service.lock_active_contact(kind, permission, contact_id, tenant, db)

    @router.put("/{contact_id}", status_code=204, dependencies=[Mutation])
    def update_contact(
        contact_id: UUID,
        data: ContactInput,
        tenant: ActiveTenant,
        user: Principal,
        db: Database,
    ) -> None:
        return service.update_contact(
            kind, permission, contact_id, data, tenant, user, db
        )

    @router.post("/{contact_id}/archive", status_code=204, dependencies=[Mutation])
    def archive_contact(
        contact_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
    ) -> None:
        return service.archive_contact(kind, permission, contact_id, tenant, user, db)

    return router


suppliers_router = contact_routes("suppliers", Permission.MANAGE_CATALOG)
customers_router = contact_routes("customers", Permission.MANAGE_SALES)
