from uuid import UUID

from fastapi import APIRouter, Response

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.inventory import Offset, Search
from app.schemas.reports import ThresholdInput as ThresholdInput
from app.services import reports as service
from app.services.reports import BELOW_THRESHOLD as BELOW_THRESHOLD
from app.services.reports import DATE_FILTER as DATE_FILTER
from app.services.reports import FINANCIAL_ROWS as FINANCIAL_ROWS
from app.services.reports import LOW_STOCK_ROWS as LOW_STOCK_ROWS
from app.services.reports import PURCHASE_EVENTS as PURCHASE_EVENTS
from app.services.reports import SALES_EVENTS as SALES_EVENTS
from app.services.reports import THRESHOLD_SOURCE as THRESHOLD_SOURCE
from app.services.reports import VALUATION_GROUPS as VALUATION_GROUPS
from app.services.reports import VALUATION_ROWS as VALUATION_ROWS
from app.services.reports import VALUATION_SOURCE as VALUATION_SOURCE
from app.services.reports import WAREHOUSE_FILTER as WAREHOUSE_FILTER
from app.services.reports import Dates as Dates
from app.services.reports import financial_report as financial_report
from app.services.reports import order_counts as order_counts
from app.services.reports import report_dates as report_dates
from app.services.reports import totals_by_currency as totals_by_currency

router = APIRouter(prefix="/api/v1", tags=["reports"])


@router.get("/dashboard")
def dashboard(
    tenant: ActiveTenant, db: Database, response: Response, dates: Dates
) -> dict:
    return service.dashboard(tenant, db, response, dates)


@router.get("/reports/sales")
def sales_report(
    tenant: ActiveTenant,
    db: Database,
    response: Response,
    dates: Dates,
    offset: Offset = 0,
) -> dict:
    return service.sales_report(tenant, db, response, dates, offset)


@router.get("/reports/purchases")
def purchases_report(
    tenant: ActiveTenant,
    db: Database,
    response: Response,
    dates: Dates,
    offset: Offset = 0,
) -> dict:
    return service.purchases_report(tenant, db, response, dates, offset)


@router.get("/reports/inventory-valuation")
def valuation_report(
    tenant: ActiveTenant,
    db: Database,
    response: Response,
    warehouse: Search = "",
    category: Search = "",
    offset: Offset = 0,
) -> dict:
    return service.valuation_report(tenant, db, response, warehouse, category, offset)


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
    return service.low_stock_report(
        tenant, db, response, warehouse, product, configured, offset
    )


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
    return service.set_stock_threshold(warehouse_id, product_id, data, tenant, user, db)
