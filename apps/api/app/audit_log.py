from uuid import UUID

from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import text

from app.access import ActiveTenant, Permission
from app.identity import Database
from app.inventory import Offset, Search, page
from app.reports import DATE_FILTER, Dates

router = APIRouter(prefix="/api/v1/audit-logs", tags=["audit log"])
AUDIT_ROWS = """
    SELECT a.id, a.organization_id, a.actor_id, u.name AS actor, a.action,
        a.entity_type, a.entity_id, a.created_at
"""
AUDIT_SOURCE = """
    FROM audit_logs a JOIN users u ON u.id = a.actor_id WHERE a.organization_id = :org
"""
VISIBLE_METADATA = frozenset(
    {
        "changed_fields",
        "destination_warehouse_id",
        "fulfillment_id",
        "invoice_number",
        "payment_id",
        "payment_status",
        "previous_role",
        "previous_status",
        "product_id",
        "quantity",
        "quantity_delta",
        "receipt_id",
        "role",
        "sales_order_id",
        "source_warehouse_id",
        "status",
        "threshold",
        "warehouse_id",
    }
)


@router.get("")
def list_audit_log(
    tenant: ActiveTenant,
    db: Database,
    dates: Dates,
    response: Response,
    actor: Search = "",
    action: Search = "",
    entity: Search = "",
    offset: Offset = 0,
) -> dict:
    tenant.require(Permission.VIEW_AUDIT_LOG)
    response.headers["Cache-Control"] = "no-store"
    return page(
        db,
        f"""
            {AUDIT_ROWS} {AUDIT_SOURCE}
            AND (strpos(lower(u.name), lower(:actor)) > 0 OR a.actor_id::text = lower(:actor))
            AND strpos(lower(a.action), lower(:action)) > 0
            AND (strpos(lower(a.entity_type), lower(:entity)) > 0 OR a.entity_id::text = lower(:entity))
            {DATE_FILTER.format(column="a.created_at")}
            ORDER BY a.created_at DESC, a.id DESC LIMIT :limit OFFSET :offset
        """,
        {
            "org": tenant.organization_id,
            "actor": actor.strip(),
            "action": action.strip(),
            "entity": entity.strip(),
            "offset": offset,
            **dates,
        },
        (),
    )


@router.get("/{entry_id}")
def audit_detail(
    entry_id: UUID, tenant: ActiveTenant, db: Database, response: Response
) -> dict:
    tenant.require(Permission.VIEW_AUDIT_LOG)
    row = (
        db.execute(
            text(f"{AUDIT_ROWS}, a.metadata {AUDIT_SOURCE} AND a.id = :id"),
            {"org": tenant.organization_id, "id": entry_id},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Audit entry not found.")
    metadata = row["metadata"]
    response.headers["Cache-Control"] = "no-store"
    return {
        **row,
        "metadata": (
            {
                key: value
                for key, value in metadata.items()
                if key in VISIBLE_METADATA and isinstance(value, str)
            }
            if isinstance(metadata, dict)
            else {}
        ),
    }
