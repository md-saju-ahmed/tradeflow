import csv
import logging
from datetime import UTC, date
from io import StringIO
from typing import Annotated, Literal, Self
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator
from sqlalchemy import Connection, text
from sqlalchemy.engine import RowMapping
from sqlalchemy.exc import OperationalError, SQLAlchemyError

from app.access import ActiveTenant, Permission, Role, permits
from app.idempotency import claim_request
from app.identity import Database, Mutation, Principal
from app.purchases import RequestKey
from app.reports import (
    FINANCIAL_ROWS,
    LOW_STOCK_ROWS,
    PURCHASE_EVENTS,
    SALES_EVENTS,
    VALUATION_GROUPS,
    VALUATION_ROWS,
)

router = APIRouter(prefix="/api/v1/report-exports", tags=["report exports"])
logger = logging.getLogger(__name__)
MAX_ROWS = 10_000
MAX_BYTES = 10 * 1024 * 1024
MAX_ATTEMPTS = 3
ReportKind = Literal["sales", "purchases", "inventory-valuation", "low-stock"]
FilterText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
PERMISSION = {
    "sales": Permission.VIEW_BUSINESS_REPORTS,
    "purchases": Permission.VIEW_BUSINESS_REPORTS,
    "inventory-valuation": Permission.VIEW_INVENTORY_COST,
    "low-stock": Permission.VIEW_LOW_STOCK_REPORT,
}
STATUS_COLUMNS = """
    id, kind, filters, error, expires_at,
    CASE WHEN expires_at <= statement_timestamp() THEN 'expired' ELSE status END AS status
"""


class ExportInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: ReportKind
    start: date | None = None
    end: date | None = None
    warehouse: FilterText = ""
    product: FilterText = ""
    category: FilterText = ""
    configured: bool = False

    @model_validator(mode="after")
    def validate_filters(self) -> Self:
        if self.start and self.end and self.start > self.end:
            raise ValueError("The start date must be on or before the end date.")
        if (
            (self.kind not in ("sales", "purchases") and (self.start or self.end))
            or (self.kind in ("sales", "purchases") and self.warehouse)
            or (self.kind != "inventory-valuation" and self.category)
            or (self.kind != "low-stock" and (self.product or self.configured))
        ):
            raise ValueError("The filters must match the report.")
        return self


def can_export(role: Role, kind: str, configured: bool) -> bool:
    return permits(role, PERMISSION[kind]) and (
        not configured or permits(role, Permission.CONFIGURE_LOW_STOCK)
    )


def require_export(role: Role, kind: str, configured: bool) -> None:
    if not can_export(role, kind, configured):
        raise HTTPException(403, "You do not have permission to export this report.")


def export_status(row: RowMapping) -> dict:
    return {name: row[name] for name in ("id", "status", "error", "expires_at")}


@router.post("", status_code=202, dependencies=[Mutation])
def request_export(
    data: ExportInput,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    key: RequestKey,
    response: Response,
) -> dict:
    require_export(tenant.role, data.kind, data.configured)
    org, requester = tenant.organization_id, user["id"]
    export_id, created = claim_request(
        db, org, requester, "report.export", key, data.model_dump_json()
    )
    if created:
        db.execute(
            text("""
                INSERT INTO report_exports (id, organization_id, requester_id, kind, filters)
                VALUES (:id, :org, :requester, :kind, CAST(:filters AS jsonb))
            """),
            {
                "id": export_id,
                "org": org,
                "requester": requester,
                "kind": data.kind,
                "filters": data.model_dump_json(exclude={"kind"}),
            },
        )
    response.headers["Cache-Control"] = "no-store"
    return export_status(find_export(db, tenant, requester, export_id))


@router.get("")
def latest_export(
    data: Annotated[ExportInput, Query()],
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    response: Response,
) -> dict:
    require_export(tenant.role, data.kind, data.configured)
    row = (
        db.execute(
            text(f"""
            SELECT {STATUS_COLUMNS} FROM report_exports
            WHERE organization_id = :org AND requester_id = :requester AND kind = :kind
              AND filters = CAST(:filters AS jsonb)
            ORDER BY created_at DESC, id DESC LIMIT 1
        """),
            {
                "org": tenant.organization_id,
                "requester": user["id"],
                "kind": data.kind,
                "filters": data.model_dump_json(exclude={"kind"}),
            },
        )
        .mappings()
        .one_or_none()
    )
    response.headers["Cache-Control"] = "no-store"
    return {"export": export_status(row) if row else None}


def find_export(
    db: Connection, tenant: ActiveTenant, requester: UUID, export_id: UUID
) -> RowMapping:
    row = (
        db.execute(
            text(f"""
            SELECT {STATUS_COLUMNS} FROM report_exports
            WHERE organization_id = :org AND requester_id = :requester AND id = :id
        """),
            {"org": tenant.organization_id, "requester": requester, "id": export_id},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Report export not found.")
    require_export(tenant.role, row["kind"], row["filters"]["configured"])
    return row


@router.get("/{export_id}")
def get_export(
    export_id: UUID,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
    response: Response,
) -> dict:
    response.headers["Cache-Control"] = "no-store"
    return export_status(find_export(db, tenant, user["id"], export_id))


@router.get("/{export_id}/download", response_class=Response)
def download_export(
    export_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> Response:
    row = find_export(db, tenant, user["id"], export_id)
    if row["status"] == "expired":
        raise HTTPException(410, "This report export has expired.")
    if row["status"] != "ready":
        raise HTTPException(409, "This report export is not ready.")
    content = db.execute(
        text("""
            SELECT content FROM report_exports
            WHERE organization_id = :org AND requester_id = :requester AND id = :id
                AND expires_at > statement_timestamp()
        """),
        {"org": tenant.organization_id, "requester": user["id"], "id": export_id},
    ).scalar_one_or_none()
    if content is None:
        raise HTTPException(410, "This report export has expired.")
    return Response(
        content=content,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{row["kind"]}.csv"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


class ExportTooLarge(Exception):
    pass


def safe_cell(value: str) -> str:
    # Quotes delimit CSV cells but do not prevent spreadsheet formula interpretation.
    if value.lstrip().startswith(("=", "+", "-", "@")) or value.startswith(
        ("\t", "\r", "\n")
    ):
        return "'" + value
    return value


def generate_csv(db: Connection, org: UUID, data: ExportInput) -> bytes:
    params = {"org": org, "limit": MAX_ROWS + 1, **data.model_dump(exclude={"kind"})}
    kind = data.kind
    if kind in ("sales", "purchases"):
        sales = kind == "sales"
        source = SALES_EVENTS if sales else PURCHASE_EVENTS
        query = f"WITH events AS ({source}) {FINANCIAL_ROWS}"
        headers = (
            "Invoice" if sales else "Purchase order",
            "Customer" if sales else "Supplier",
            "Issued at (UTC)" if sales else "Received at (UTC)",
            "Currency",
            "Total",
        )
        rows = (
            (
                f'INV-{row["number"]:06d}' if sales else f'PO-{row["number"]:04d}',
                safe_cell(row["contact"] or ""),
                row["occurred_at"].astimezone(UTC).isoformat(),
                row["currency"],
                row["total"],
            )
            for row in db.execute(text(query + " LIMIT :limit"), params).mappings()
        )
    elif kind == "inventory-valuation":
        currency = db.execute(
            text("SELECT currency FROM organizations WHERE id = :org"), params
        ).scalar_one()
        query = f"WITH groups AS ({VALUATION_GROUPS}) {VALUATION_ROWS}"
        headers = (
            "Warehouse",
            "Warehouse code",
            "Category",
            "Currency",
            "Estimated value",
        )
        rows = (
            (
                safe_cell(row["warehouse"]),
                safe_cell(row["warehouse_code"]),
                safe_cell(row["category"] or "Uncategorized"),
                currency,
                row["value"],
            )
            for row in db.execute(text(query + " LIMIT :limit"), params).mappings()
        )
    else:
        headers = (
            "Product",
            "SKU",
            "Warehouse",
            "Warehouse code",
            "Unit",
            "Available",
            "Threshold",
            "Status",
        )
        rows = (
            (
                *(
                    safe_cell(row[field])
                    for field in (
                        "product",
                        "sku",
                        "warehouse",
                        "warehouse_code",
                        "unit",
                    )
                ),
                row["available"],
                row["threshold"],
                "Low stock" if row["low_stock"] else "At or above threshold",
            )
            for row in db.execute(
                text(LOW_STOCK_ROWS + " LIMIT :limit"), params
            ).mappings()
        )
    content = bytearray()
    line = StringIO(newline="")
    writer = csv.writer(line)
    writer.writerow(headers)
    content.extend(line.getvalue().encode("utf-8"))
    for count, row in enumerate(rows, 1):
        line.seek(0)
        line.truncate()
        writer.writerow(row)
        content.extend(line.getvalue().encode("utf-8"))
        if count > MAX_ROWS or len(content) > MAX_BYTES:
            raise ExportTooLarge
    return bytes(content)


def requester_can_export(db: Connection, job: RowMapping, data: ExportInput) -> bool:
    role = db.execute(
        text("""
            SELECT m.role FROM memberships m
            JOIN organizations o ON o.id = m.organization_id AND o.status = 'active'
            JOIN users u ON u.id = m.user_id AND u.status = 'active'
            WHERE m.organization_id = :organization_id AND m.user_id = :requester_id AND m.status = 'active'
        """),
        job,
    ).scalar_one_or_none()
    return role is not None and can_export(Role(role), data.kind, data.configured)


def process_export(db: Connection) -> None:
    job = (
        db.execute(
            text("""
            SELECT id, organization_id, requester_id, kind, filters, attempts
            FROM report_exports WHERE status = 'processing'
                AND next_attempt_at <= statement_timestamp() AND expires_at > statement_timestamp()
            ORDER BY next_attempt_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
        """),
        )
        .mappings()
        .one_or_none()
    )
    if job is None:
        return
    data = ExportInput(kind=job["kind"], **job["filters"])
    attempts = job["attempts"] + 1
    error = None
    content = None
    try:
        with db.begin_nested():
            db.execute(text("SET LOCAL statement_timeout = '20s'"))
            if requester_can_export(db, job, data):
                content = generate_csv(db, job["organization_id"], data)
                if not requester_can_export(db, job, data):
                    content = None
            if content is None:
                error = "Access to this report changed before the export could finish."
    except ExportTooLarge:
        error = "This export exceeds 10,000 rows or 10 MiB. Narrow the report filters and try again."
    except OperationalError:
        logger.warning(
            "Report export %s encountered a database error on attempt %s",
            job["id"],
            attempts,
        )
        if attempts >= MAX_ATTEMPTS:
            error = "The export could not be generated. Try requesting it again."
    except SQLAlchemyError:
        logger.exception("Report export %s failed", job["id"])
        error = "The export could not be generated. Try requesting it again."

    db.execute(
        text("""
            UPDATE report_exports SET attempts = :attempts, content = :content, error = :error,
                status = :status, next_attempt_at = statement_timestamp() + (:delay * interval '1 second'),
                expires_at = CASE WHEN :status = 'ready' THEN statement_timestamp() + interval '7 days'
                    ELSE expires_at END
            WHERE id = :id
        """),
        {
            "id": job["id"],
            "attempts": attempts,
            "content": content,
            "error": error,
            "status": "failed" if error else "ready" if content else "processing",
            "delay": 5 * 2 ** (attempts - 1),
        },
    )


def delete_expired(db: Connection) -> None:
    db.execute(
        text("DELETE FROM report_exports WHERE expires_at <= statement_timestamp()")
    )
    db.execute(
        text(
            "DELETE FROM idempotency_records WHERE expires_at <= statement_timestamp()"
        )
    )
