from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import Connection, text
from sqlalchemy.exc import IntegrityError

from app.access import ActiveTenant, Permission, permits
from app.audit import record_audit
from app.identity import Database, Mutation, Name, Principal

router = APIRouter(prefix="/api/v1")
Price = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=4)]
Definition = Literal["categories", "units"]
DEFINITION_TABLES = {"categories": "categories", "units": "units_of_measure"}
PAGE_SIZE = 25
PRODUCT_QUERY = """
    SELECT p.id, p.sku, p.name, p.category_id, c.name AS category,
           p.unit_id, u.name AS unit, p.description, p.selling_price, p.status,
           CASE WHEN :can_view_cost THEN p.cost_price END AS cost_price, o.currency
    FROM products p
    JOIN organizations o ON o.id = p.organization_id
    JOIN units_of_measure u ON u.id = p.unit_id AND u.organization_id = p.organization_id
    LEFT JOIN categories c ON c.id = p.category_id AND c.organization_id = p.organization_id
    WHERE p.organization_id = :org
"""


class ProductInput(BaseModel):
    name: Name
    sku: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)
    ]
    category_id: UUID | None = None
    unit_id: UUID
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, max_length=2000)
    ] = ""
    cost_price: Price
    selling_price: Price


class DefinitionInput(BaseModel):
    name: Name


def product_payload(row) -> dict:
    result = dict(row)
    result["selling_price"] = str(result["selling_price"])
    if result["cost_price"] is None:
        del result["cost_price"]
    else:
        result["cost_price"] = str(result["cost_price"])
    return result


@router.get("/products")
def list_products(
    tenant: ActiveTenant,
    db: Database,
    q: Annotated[str, Query(max_length=120)] = "",
    status: Literal["active", "archived", "all"] = "active",
    category_id: UUID | None = None,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    escaped = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    rows = (
        db.execute(
            text(PRODUCT_QUERY + """
            AND (:status = 'all' OR p.status = :status)
            AND (CAST(:category AS uuid) IS NULL OR p.category_id = :category)
            AND (p.name ILIKE :search OR p.sku ILIKE :search)
            ORDER BY lower(p.name), p.id LIMIT :limit OFFSET :offset
        """),
            {
                "org": tenant.organization_id,
                "status": status,
                "category": category_id,
                "search": f"%{escaped}%",
                "limit": PAGE_SIZE + 1,
                "offset": offset,
                "can_view_cost": permits(tenant.role, Permission.VIEW_INVENTORY_COST),
            },
        )
        .mappings()
        .all()
    )
    return {
        "items": [product_payload(row) for row in rows[:PAGE_SIZE]],
        "has_more": len(rows) > PAGE_SIZE,
    }


@router.get("/products/{product_id}")
def product_detail(product_id: UUID, tenant: ActiveTenant, db: Database) -> dict:
    row = (
        db.execute(
            text(PRODUCT_QUERY + " AND p.id = :id"),
            {
                "id": product_id,
                "org": tenant.organization_id,
                "can_view_cost": permits(tenant.role, Permission.VIEW_INVENTORY_COST),
            },
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Product not found.")
    return product_payload(row)


def lock_product(db: Connection, product_id: UUID, org: UUID) -> None:
    status = db.execute(
        text(
            "SELECT status FROM products WHERE id = :id AND organization_id = :org FOR UPDATE"
        ),
        {"id": product_id, "org": org},
    ).scalar_one_or_none()
    if status is None:
        raise HTTPException(404, "Product not found.")
    if status == "archived":
        raise HTTPException(409, "Archived products are read-only.")


@router.post("/products", status_code=201, dependencies=[Mutation])
def create_product(
    data: ProductInput, tenant: ActiveTenant, user: Principal, db: Database
) -> dict:
    tenant.require(Permission.MANAGE_CATALOG)
    product = uuid4()
    try:
        db.execute(
            text("""
                INSERT INTO products (id, organization_id, sku, name, category_id, unit_id, description, cost_price, selling_price)
                VALUES (:id, :org, upper(:sku), :name, :category_id, :unit_id, :description, :cost_price, :selling_price)
            """),
            {"id": product, "org": tenant.organization_id, **data.model_dump()},
        )
    except IntegrityError as exc:
        product_conflict(exc)
    record_audit(
        db, tenant.organization_id, user["id"], "product.created", "product", product
    )
    return {"id": product}


@router.put("/products/{product_id}", status_code=204, dependencies=[Mutation])
def update_product(
    product_id: UUID,
    data: ProductInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    tenant.require(Permission.MANAGE_CATALOG)
    lock_product(db, product_id, tenant.organization_id)
    try:
        db.execute(
            text("""
                UPDATE products SET sku = upper(:sku), name = :name, category_id = :category_id,
                    unit_id = :unit_id, description = :description, cost_price = :cost_price,
                    selling_price = :selling_price, updated_at = now()
                WHERE id = :id AND organization_id = :org
            """),
            {"id": product_id, "org": tenant.organization_id, **data.model_dump()},
        )
    except IntegrityError as exc:
        product_conflict(exc)
    record_audit(
        db, tenant.organization_id, user["id"], "product.updated", "product", product_id
    )


def product_conflict(exc: IntegrityError) -> None:
    if (
        exc.orig.sqlstate == "23505"
        and exc.orig.diag.constraint_name == "uq_products_sku"
    ):
        raise HTTPException(
            409, "This SKU already belongs to a product in this organization."
        ) from exc
    if exc.orig.sqlstate == "23503":
        raise HTTPException(
            422, "Choose a category and unit from this organization."
        ) from exc
    raise exc


@router.post("/products/{product_id}/archive", status_code=204, dependencies=[Mutation])
def archive_product(
    product_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> None:
    tenant.require(Permission.MANAGE_CATALOG)
    lock_product(db, product_id, tenant.organization_id)
    db.execute(
        text(
            "UPDATE products SET status = 'archived', updated_at = now() WHERE id = :id AND organization_id = :org"
        ),
        {"id": product_id, "org": tenant.organization_id},
    )
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        "product.archived",
        "product",
        product_id,
    )


@router.get("/catalog/{kind}")
def list_definitions(
    kind: Definition,
    tenant: ActiveTenant,
    db: Database,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
    table = DEFINITION_TABLES[kind]
    rows = (
        db.execute(
            text(
                f"SELECT id, name FROM {table} WHERE organization_id = :org ORDER BY lower(name), id LIMIT :limit OFFSET :offset"
            ),
            {"org": tenant.organization_id, "limit": PAGE_SIZE + 1, "offset": offset},
        )
        .mappings()
        .all()
    )
    return {
        "items": [dict(row) for row in rows[:PAGE_SIZE]],
        "has_more": len(rows) > PAGE_SIZE,
    }


@router.post("/catalog/{kind}", status_code=201, dependencies=[Mutation])
def create_definition(
    kind: Definition,
    data: DefinitionInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> dict:
    return save_definition(kind, data, tenant, user, db)


@router.put("/catalog/{kind}/{definition_id}", dependencies=[Mutation])
def update_definition(
    kind: Definition,
    definition_id: UUID,
    data: DefinitionInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> dict:
    return save_definition(kind, data, tenant, user, db, definition_id)


def save_definition(
    kind: Definition,
    data: DefinitionInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    definition_id: UUID | None = None,
) -> dict:
    tenant.require(Permission.MANAGE_CATALOG)
    table = DEFINITION_TABLES[kind]
    identifier = definition_id or uuid4()
    statement = (
        f"UPDATE {table} SET name = :name WHERE id = :id AND organization_id = :org RETURNING id"
        if definition_id
        else f"INSERT INTO {table} (id, organization_id, name) VALUES (:id, :org, :name) RETURNING id"
    )
    try:
        saved = db.execute(
            text(statement),
            {"id": identifier, "org": tenant.organization_id, "name": data.name},
        ).scalar_one_or_none()
    except IntegrityError as exc:
        if exc.orig.sqlstate == "23505":
            raise HTTPException(
                409, "This name is already in use in this organization."
            ) from exc
        raise
    if saved is None:
        raise HTTPException(404, "Catalog entry not found.")
    entity = "category" if kind == "categories" else "unit_of_measure"
    record_audit(
        db,
        tenant.organization_id,
        user["id"],
        f"{entity}.{'updated' if definition_id else 'created'}",
        entity,
        saved,
    )
    return {"id": saved}
