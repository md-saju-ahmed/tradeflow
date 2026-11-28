from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import Connection, text

from app.access import ActiveTenant, Permission, permits
from app.identity import Database

router = APIRouter(prefix="/api/v1/inventory", tags=["inventory"])
MovementType = Literal[
    "receipt",
    "reservation",
    "release",
    "fulfillment",
    "adjustment",
    "transfer_out",
    "transfer_in",
]
Offset = Annotated[int, Query(ge=0)]
Search = Annotated[str, Query(max_length=120)]
PAGE_SIZE = 25

SCOPE = """
    JOIN warehouses w ON w.organization_id = i.organization_id AND w.id = i.warehouse_id
    JOIN products p ON p.organization_id = i.organization_id AND p.id = i.product_id
    JOIN units_of_measure u ON u.organization_id = p.organization_id AND u.id = p.unit_id
    WHERE i.organization_id = :org
        AND (CAST(:warehouse AS uuid) IS NULL OR i.warehouse_id = :warehouse)
        AND (CAST(:product AS uuid) IS NULL OR i.product_id = :product)
        AND (strpos(lower(w.name), lower(:warehouse_text)) > 0 OR strpos(lower(w.code), lower(:warehouse_text)) > 0)
        AND (strpos(lower(p.name), lower(:product_text)) > 0 OR strpos(lower(p.sku), lower(:product_text)) > 0)
"""
ITEM = """
    w.id AS warehouse_id, w.name AS warehouse, w.code AS warehouse_code,
    p.id AS product_id, p.name AS product, p.sku, u.name AS unit
"""


def page(db: Connection, query: str, values: dict, quantities: tuple[str, ...]) -> dict:
    rows = db.execute(text(query), {**values, "limit": PAGE_SIZE + 1}).mappings().all()
    return {
        "items": [
            {**row, **{key: str(row[key]) for key in quantities}}
            for row in rows[:PAGE_SIZE]
        ],
        "has_more": len(rows) > PAGE_SIZE,
    }


@router.get("/balances")
def balances(
    tenant: ActiveTenant,
    db: Database,
    warehouse_id: UUID | None = None,
    product_id: UUID | None = None,
    warehouse: Search = "",
    product: Search = "",
    offset: Offset = 0,
) -> dict:
    return page(
        db,
        f"""
            SELECT {ITEM}, i.on_hand_quantity, i.reserved_quantity, i.available_quantity,
                CASE WHEN :can_view_low_stock THEN coalesce(i.available_quantity < t.threshold, false) END AS low_stock
            FROM inventory_balances i
            LEFT JOIN stock_thresholds t ON t.organization_id = i.organization_id
                AND t.warehouse_id = i.warehouse_id AND t.product_id = i.product_id
            {SCOPE}
            ORDER BY lower(w.name), w.id, lower(p.name), p.id LIMIT :limit OFFSET :offset
        """,
        {
            "org": tenant.organization_id,
            "can_view_low_stock": permits(
                tenant.role, Permission.VIEW_LOW_STOCK_REPORT
            ),
            "warehouse": warehouse_id,
            "product": product_id,
            "warehouse_text": warehouse.strip(),
            "product_text": product.strip(),
            "offset": offset,
        },
        ("on_hand_quantity", "reserved_quantity", "available_quantity"),
    )


@router.get("/movements")
def movements(
    tenant: ActiveTenant,
    db: Database,
    warehouse_id: UUID | None = None,
    product_id: UUID | None = None,
    warehouse: Search = "",
    product: Search = "",
    movement_type: MovementType | None = None,
    start: date | None = None,
    end: date | None = None,
    offset: Offset = 0,
) -> dict:
    if start and end and start > end:
        raise HTTPException(422, "The start date must be on or before the end date.")
    return page(
        db,
        f"""
            SELECT {ITEM}, i.id, i.created_at, i.movement_type, i.on_hand_delta,
                i.reserved_delta, i.source_type, i.source_id, i.reason, a.name AS actor
            FROM inventory_movements i JOIN users a ON a.id = i.actor_id {SCOPE}
            AND (CAST(:kind AS text) IS NULL OR i.movement_type = :kind)
            AND (CAST(:start AS date) IS NULL OR i.created_at >= (CAST(:start AS date)::timestamp AT TIME ZONE 'UTC'))
            AND (CAST(:end AS date) IS NULL OR i.created_at < ((CAST(:end AS date) + 1)::timestamp AT TIME ZONE 'UTC'))
            ORDER BY i.created_at DESC, i.id DESC LIMIT :limit OFFSET :offset
        """,
        {
            "org": tenant.organization_id,
            "warehouse": warehouse_id,
            "product": product_id,
            "kind": movement_type,
            "warehouse_text": warehouse.strip(),
            "product_text": product.strip(),
            "start": start,
            "end": end,
            "offset": offset,
        },
        ("on_hand_delta", "reserved_delta"),
    )


def reconcile_inventory(db: Connection, organization_id: UUID) -> list[dict]:
    rows = db.execute(
        text("""
            WITH ledger AS (
                SELECT warehouse_id, product_id, sum(on_hand_delta) AS on_hand,
                       sum(reserved_delta) AS reserved
                FROM inventory_movements WHERE organization_id = :org
                GROUP BY warehouse_id, product_id
            ), balances AS (
                SELECT warehouse_id, product_id, on_hand_quantity, reserved_quantity
                FROM inventory_balances WHERE organization_id = :org
            )
            SELECT warehouse_id, product_id, l.on_hand AS ledger_on_hand, l.reserved AS ledger_reserved,
                   b.on_hand_quantity AS balance_on_hand, b.reserved_quantity AS balance_reserved
            FROM ledger l FULL OUTER JOIN balances b USING (warehouse_id, product_id)
            WHERE l.on_hand IS DISTINCT FROM b.on_hand_quantity
               OR l.reserved IS DISTINCT FROM b.reserved_quantity
            ORDER BY warehouse_id, product_id
        """),
        {"org": organization_id},
    ).mappings()
    return [dict(row) for row in rows]
