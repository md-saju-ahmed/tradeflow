from datetime import date
from decimal import Decimal
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import Connection, text

from app.access import ActiveTenant, Permission, permits
from app.audit import record_audit
from app.identity import Database, Mutation, Principal
from app.inventory import Offset, Search, page

router = APIRouter(prefix="/api/v1", tags=["reports"])

DATE_FILTER = """
    AND (CAST(:start AS date) IS NULL OR {column} >= (CAST(:start AS date)::timestamp AT TIME ZONE 'UTC'))
    AND (CAST(:end AS date) IS NULL OR {column} < ((CAST(:end AS date) + 1)::timestamp AT TIME ZONE 'UTC'))
"""
SALES_EVENTS = """
    SELECT i.id, i.id AS source_id, i.invoice_number AS number,
        i.snapshot -> 'customer' ->> 'name' AS contact, i.issued_at AS occurred_at,
        i.currency, i.total
    FROM invoices i
    WHERE i.organization_id = :org AND i.voided_at IS NULL
""" + DATE_FILTER.format(column="i.issued_at")
PURCHASE_EVENTS = """
    SELECT r.id, o.id AS source_id, o.order_number AS number, s.name AS contact,
        r.created_at AS occurred_at, o.currency, sum(l.accepted_quantity * l.unit_cost) AS total
    FROM purchase_receipts r
    JOIN purchase_receipt_items l ON l.organization_id = r.organization_id
        AND l.purchase_order_id = r.purchase_order_id AND l.receipt_id = r.id
    JOIN purchase_orders o ON o.organization_id = r.organization_id AND o.id = r.purchase_order_id
    JOIN suppliers s ON s.organization_id = o.organization_id AND s.id = o.supplier_id
    WHERE r.organization_id = :org
    """ + DATE_FILTER.format(column="r.created_at") + " GROUP BY r.id, o.id, s.name"
VALUATION_SOURCE = """
    FROM inventory_balances i
    JOIN warehouses w ON w.organization_id = i.organization_id AND w.id = i.warehouse_id
    JOIN products p ON p.organization_id = i.organization_id AND p.id = i.product_id
    LEFT JOIN categories c ON c.organization_id = p.organization_id AND c.id = p.category_id
    WHERE i.organization_id = :org AND i.on_hand_quantity > 0
"""
THRESHOLD_SOURCE = """
    FROM stock_thresholds t
    JOIN warehouses w ON w.organization_id = t.organization_id AND w.id = t.warehouse_id
    JOIN products p ON p.organization_id = t.organization_id AND p.id = t.product_id
    JOIN units_of_measure u ON u.organization_id = p.organization_id AND u.id = p.unit_id
    LEFT JOIN inventory_balances i ON i.organization_id = t.organization_id
        AND i.warehouse_id = t.warehouse_id AND i.product_id = t.product_id
    WHERE w.status = 'active' AND p.status = 'active'
"""
BELOW_THRESHOLD = "coalesce(i.available_quantity, 0) < t.threshold"
WAREHOUSE_FILTER = """
    AND (strpos(lower(w.name), lower(:warehouse)) > 0 OR strpos(lower(w.code), lower(:warehouse)) > 0)
"""


FINANCIAL_ROWS = """
    SELECT id, source_id, number, contact, occurred_at, currency, total::text AS total
    FROM events ORDER BY occurred_at DESC, id DESC
"""
VALUATION_GROUPS = f"""
    SELECT w.id AS warehouse_id, w.name AS warehouse, w.code AS warehouse_code,
        c.id AS category_id, c.name AS category, sum(i.on_hand_quantity * p.cost_price) AS value
    {VALUATION_SOURCE} {WAREHOUSE_FILTER}
    AND strpos(lower(coalesce(c.name, 'Uncategorized')), lower(:category)) > 0
    GROUP BY w.id, c.id
"""
VALUATION_ROWS = """
    SELECT warehouse_id, warehouse, warehouse_code, category_id, category, value::text AS value
    FROM groups ORDER BY lower(warehouse), warehouse_id, lower(category) NULLS LAST, category_id
"""
LOW_STOCK_ROWS = f"""
    SELECT w.id AS warehouse_id, w.name AS warehouse, w.code AS warehouse_code,
        p.id AS product_id, p.name AS product, p.sku, u.name AS unit,
        coalesce(i.available_quantity, 0)::text AS available, t.threshold::text AS threshold,
        {BELOW_THRESHOLD} AS low_stock
    {THRESHOLD_SOURCE} {WAREHOUSE_FILTER}
    AND t.organization_id = :org
    AND (:configured OR {BELOW_THRESHOLD})
    AND (strpos(lower(p.name), lower(:product)) > 0 OR strpos(lower(p.sku), lower(:product)) > 0)
    ORDER BY lower(w.name), w.id, lower(p.name), p.id
"""


def report_dates(start: date | None = None, end: date | None = None) -> dict:
    if start and end and start > end:
        raise HTTPException(422, "The start date must be on or before the end date.")
    return {"start": start, "end": end}


Dates = Annotated[dict, Depends(report_dates)]


def financial_report(db: Connection, source: str, params: dict) -> dict:
    row = (
        db.execute(
            text(f"""
            WITH events AS ({source}),
            summary AS (
                SELECT currency, count(*) AS count, sum(total)::text AS total
                FROM events GROUP BY currency
            ), daily AS (
                SELECT (occurred_at AT TIME ZONE 'UTC')::date AS day, currency,
                    sum(total)::text AS total
                FROM events GROUP BY day, currency
            ), latest_days AS (
                SELECT DISTINCT day FROM daily ORDER BY day DESC LIMIT 32
            ), entries AS (
                {FINANCIAL_ROWS} LIMIT 26 OFFSET :offset
            )
            SELECT
                coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY currency) FROM summary s), '[]') AS totals,
                coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY day, currency) FROM daily d
                    WHERE day IN (SELECT day FROM latest_days ORDER BY day DESC LIMIT 31)), '[]') AS trend,
                (SELECT count(*) > 31 FROM latest_days) AS trend_limited,
                coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY occurred_at DESC, id DESC) FROM entries e), '[]') AS items
        """),
            params,
        )
        .mappings()
        .one()
    )
    return {**row, "items": row["items"][:25], "has_more": len(row["items"]) > 25}


def order_counts(db: Connection, table: str, pending: str, params: dict) -> dict:
    return dict(
        db.execute(
            text(f"""
            SELECT count(*) FILTER (WHERE true {DATE_FILTER.format(column="created_at")}) AS count,
                count(*) FILTER (WHERE status IN ({pending})) AS pending
            FROM {table} WHERE organization_id = :org
        """),
            params,
        )
        .mappings()
        .one()
    )


def totals_by_currency(db: Connection, source: str, params: dict) -> list[dict]:
    return [
        dict(row)
        for row in db.execute(
            text(f"""
            SELECT currency, sum(total)::text AS total FROM ({source}) events
            GROUP BY currency ORDER BY currency
        """),
            params,
        ).mappings()
    ]


@router.get("/dashboard")
def dashboard(
    tenant: ActiveTenant, db: Database, response: Response, dates: Dates
) -> dict:
    tenant.require(Permission.VIEW_WORKSPACE)
    response.headers["Cache-Control"] = "no-store"
    params = {"org": tenant.organization_id, **dates}
    result = {
        "sales_orders": order_counts(
            db, "sales_orders", "'confirmed', 'partially_fulfilled'", params
        )
    }
    if permits(tenant.role, Permission.VIEW_PURCHASES):
        result["purchase_orders"] = order_counts(
            db,
            "purchase_orders",
            "'pending_approval', 'approved', 'partially_received'",
            params,
        )
    if permits(tenant.role, Permission.VIEW_BUSINESS_REPORTS):
        result["sales"] = totals_by_currency(db, SALES_EVENTS, params)
        result["purchases"] = totals_by_currency(db, PURCHASE_EVENTS, params)
        result["valuation"] = dict(
            db.execute(
                text(f"""
                SELECT coalesce(sum(i.on_hand_quantity * p.cost_price), 0)::text AS total,
                    (SELECT currency FROM organizations WHERE id = :org) AS currency
                {VALUATION_SOURCE}
            """),
                params,
            )
            .mappings()
            .one()
        )
    if permits(tenant.role, Permission.VIEW_LOW_STOCK_REPORT):
        result["low_stock_products"] = db.execute(
            text(
                f"SELECT count(DISTINCT t.product_id) {THRESHOLD_SOURCE} AND t.organization_id = :org AND {BELOW_THRESHOLD}"
            ),
            params,
        ).scalar_one()
    if permits(tenant.role, Permission.VIEW_AUDIT_LOG):
        result["recent_activity"] = [
            dict(row)
            for row in db.execute(
                text("""
                SELECT a.id, a.action, a.created_at, u.name AS actor
                FROM audit_logs a JOIN users u ON u.id = a.actor_id
                WHERE a.organization_id = :org ORDER BY a.created_at DESC, a.id DESC LIMIT 5
            """),
                params,
            ).mappings()
        ]
    return result


@router.get("/reports/sales")
def sales_report(
    tenant: ActiveTenant,
    db: Database,
    response: Response,
    dates: Dates,
    offset: Offset = 0,
) -> dict:
    tenant.require(Permission.VIEW_BUSINESS_REPORTS)
    response.headers["Cache-Control"] = "no-store"
    return financial_report(
        db, SALES_EVENTS, {"org": tenant.organization_id, "offset": offset, **dates}
    )


@router.get("/reports/purchases")
def purchases_report(
    tenant: ActiveTenant,
    db: Database,
    response: Response,
    dates: Dates,
    offset: Offset = 0,
) -> dict:
    tenant.require(Permission.VIEW_BUSINESS_REPORTS)
    response.headers["Cache-Control"] = "no-store"
    return financial_report(
        db, PURCHASE_EVENTS, {"org": tenant.organization_id, "offset": offset, **dates}
    )


@router.get("/reports/inventory-valuation")
def valuation_report(
    tenant: ActiveTenant,
    db: Database,
    response: Response,
    warehouse: Search = "",
    category: Search = "",
    offset: Offset = 0,
) -> dict:
    tenant.require(Permission.VIEW_INVENTORY_COST)
    response.headers["Cache-Control"] = "no-store"
    row = (
        db.execute(
            text(f"""
            WITH groups AS ({VALUATION_GROUPS}), entries AS (
                {VALUATION_ROWS} LIMIT 26 OFFSET :offset
            )
            SELECT
                (SELECT coalesce(sum(value), 0)::text FROM groups) AS total,
                (SELECT currency FROM organizations WHERE id = :org) AS currency,
                coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY lower(warehouse), warehouse_id,
                    lower(category) NULLS LAST, category_id) FROM entries e), '[]') AS items
        """),
            {
                "org": tenant.organization_id,
                "warehouse": warehouse.strip(),
                "category": category.strip(),
                "offset": offset,
            },
        )
        .mappings()
        .one()
    )
    return {**row, "items": row["items"][:25], "has_more": len(row["items"]) > 25}


@router.get("/reports/low-stock")
def low_stock_report(
    tenant: ActiveTenant,
    db: Database,
    response: Response,
    warehouse: Search = "",
    product: Search = "",
    configured: bool = False,
    offset: Offset = 0,
) -> dict:
    tenant.require(Permission.VIEW_LOW_STOCK_REPORT)
    if configured:
        tenant.require(Permission.CONFIGURE_LOW_STOCK)
    response.headers["Cache-Control"] = "no-store"
    return page(
        db,
        LOW_STOCK_ROWS + " LIMIT :limit OFFSET :offset",
        {
            "org": tenant.organization_id,
            "warehouse": warehouse.strip(),
            "product": product.strip(),
            "configured": configured,
            "offset": offset,
        },
        (),
    )


class ThresholdInput(BaseModel):
    threshold: Annotated[Decimal, Field(ge=0, max_digits=18, decimal_places=4)]


@router.put(
    "/warehouses/{warehouse_id}/stock-thresholds/{product_id}",
    status_code=204,
    dependencies=[Mutation],
)
def set_stock_threshold(
    warehouse_id: UUID,
    product_id: UUID,
    data: ThresholdInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    tenant.require(Permission.CONFIGURE_LOW_STOCK)
    org = tenant.organization_id
    params = {
        "org": org,
        "warehouse": warehouse_id,
        "product": product_id,
        "id": uuid4(),
        "threshold": data.threshold,
    }
    warehouse = db.execute(
        text(
            "SELECT status FROM warehouses WHERE organization_id = :org AND id = :warehouse FOR SHARE"
        ),
        params,
    ).scalar_one_or_none()
    product = db.execute(
        text(
            "SELECT status FROM products WHERE organization_id = :org AND id = :product FOR SHARE"
        ),
        params,
    ).scalar_one_or_none()
    if warehouse is None or product is None:
        raise HTTPException(404, "Warehouse or product not found.")
    if warehouse != "active" or product != "active":
        raise HTTPException(409, "Select an active warehouse and product.")
    threshold_id = db.execute(
        text("""
            INSERT INTO stock_thresholds (id, organization_id, warehouse_id, product_id, threshold)
            VALUES (:id, :org, :warehouse, :product, :threshold)
            ON CONFLICT (organization_id, warehouse_id, product_id) DO UPDATE SET threshold = EXCLUDED.threshold
            WHERE stock_thresholds.threshold IS DISTINCT FROM EXCLUDED.threshold
            RETURNING id
        """),
        params,
    ).scalar_one_or_none()
    if threshold_id is not None:
        record_audit(
            db,
            org,
            user["id"],
            "stock_threshold.set",
            "stock_threshold",
            threshold_id,
            {
                "warehouse_id": str(warehouse_id),
                "product_id": str(product_id),
                "threshold": f"{data.threshold:.4f}",
            },
        )
