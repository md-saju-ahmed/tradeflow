from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Query

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.schemas.catalog import DefinitionInput as DefinitionInput
from app.schemas.catalog import Price as Price
from app.schemas.catalog import ProductInput as ProductInput
from app.services import catalog as service
from app.services.catalog import DEFINITION_TABLES as DEFINITION_TABLES
from app.services.catalog import PAGE_SIZE as PAGE_SIZE
from app.services.catalog import PRODUCT_QUERY as PRODUCT_QUERY
from app.services.catalog import Definition as Definition
from app.services.catalog import lock_product as lock_product
from app.services.catalog import product_conflict as product_conflict
from app.services.catalog import product_payload as product_payload
from app.services.catalog import save_definition as save_definition

router = APIRouter(prefix="/api/v1")


@router.get("/products")
def list_products(
    tenant: ActiveTenant,
    db: Database,
    q: Annotated[str, Query(max_length=120)] = "",
    status: Literal["active", "archived", "all"] = "active",
    category_id: UUID | None = None,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    return service.list_products(tenant, db, q, status, category_id, offset)


@router.get("/products/{product_id}")
def product_detail(product_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
    return service.product_detail(product_id, tenant, db)


@router.post("/products", status_code=201, dependencies=[Mutation])
def create_product(
    data: ProductInput, tenant: ActiveTenant, user: Principal, db: Database
) -> dict:
    return service.create_product(data, tenant, user, db)


@router.put("/products/{product_id}", status_code=204, dependencies=[Mutation])
def update_product(
    product_id: UUID,
    data: ProductInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    return service.update_product(product_id, data, tenant, user, db)


@router.post("/products/{product_id}/archive", status_code=204, dependencies=[Mutation])
def archive_product(
    product_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> None:
    return service.archive_product(product_id, tenant, user, db)


@router.get("/catalog/{kind}")
def list_definitions(
    kind: Definition,
    tenant: ActiveTenant,
    db: Database,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    return service.list_definitions(kind, tenant, db, offset)


@router.post("/catalog/{kind}", status_code=201, dependencies=[Mutation])
def create_definition(
    kind: Definition,
    data: DefinitionInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> dict:
    return service.create_definition(kind, data, tenant, user, db)


@router.put("/catalog/{kind}/{definition_id}", dependencies=[Mutation])
def update_definition(
    kind: Definition,
    definition_id: UUID,
    data: DefinitionInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> dict:
    return service.update_definition(kind, definition_id, data, tenant, user, db)
