import os
from typing import Literal

from fastapi import Depends, FastAPI, Response
from pydantic import BaseModel
from redis import Redis
from redis.backoff import NoBackoff
from redis.exceptions import RedisError
from redis.retry import Retry
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.pool import NullPool

from app.adjustments import router as adjustments_router
from app.audit_log import router as audit_log_router
from app.catalog import router as catalog_router
from app.contacts import customers_router, suppliers_router
from app.errors import install_error_handlers
from app.fulfillment import router as fulfillment_router
from app.identity import router as identity_router
from app.inventory import router as inventory_router
from app.invoices import router as invoices_router
from app.jobs import dispatch_after_response
from app.jobs import router as jobs_router
from app.notifications import router as notifications_router
from app.organizations import router as organizations_router
from app.purchases import router as purchases_router
from app.receipts import router as receipts_router
from app.report_exports import router as report_exports_router
from app.reports import router as reports_router
from app.sales import router as sales_router
from app.team import router as team_router
from app.transfers import router as transfers_router
from app.warehouses import router as warehouses_router

app = FastAPI(title="TradeFlow API", dependencies=[Depends(dispatch_after_response)])
app.include_router(jobs_router)
install_error_handlers(app)
app.include_router(identity_router)
app.include_router(organizations_router)
app.include_router(team_router)
app.include_router(catalog_router)
app.include_router(suppliers_router)
app.include_router(customers_router)
app.include_router(warehouses_router)
app.include_router(inventory_router)
app.include_router(adjustments_router)
app.include_router(transfers_router)
app.include_router(purchases_router)
app.include_router(receipts_router)
app.include_router(sales_router)
app.include_router(fulfillment_router)
app.include_router(invoices_router)
app.include_router(reports_router)
app.include_router(report_exports_router)
app.include_router(notifications_router)
app.include_router(audit_log_router)


class HealthResponse(BaseModel):
    status: Literal["ok"]


class ReadinessResponse(BaseModel):
    status: Literal["ok", "unavailable"]
    postgres: Literal["ok", "unavailable"]
    redis: Literal["ok", "unavailable"]


def postgres_is_ready() -> bool:
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        return False

    try:
        engine = create_engine(
            database_url,
            poolclass=NullPool,
            connect_args={"connect_timeout": 2, "options": "-c statement_timeout=2000"},
        )
        with engine.connect() as connection:
            return connection.scalar(text("SELECT 1")) == 1
    except SQLAlchemyError:
        return False


def redis_is_ready() -> bool:
    redis_url = os.getenv("REDIS_URL")
    if not redis_url:
        return False

    try:
        with Redis.from_url(
            redis_url,
            socket_connect_timeout=1,
            socket_timeout=1,
            retry=Retry(NoBackoff(), 0),
        ) as client:
            return bool(client.ping())
    except (RedisError, ValueError):
        return False


@app.get("/api/v1/health")
def health() -> HealthResponse:
    return HealthResponse(status="ok")


@app.get("/api/v1/health/ready", responses={503: {"model": ReadinessResponse}})
def readiness(response: Response) -> ReadinessResponse:
    postgres_ready = postgres_is_ready()
    redis_ready = redis_is_ready()
    ready = postgres_ready and redis_ready
    if not ready:
        response.status_code = 503
    return ReadinessResponse(
        status="ok" if ready else "unavailable",
        postgres="ok" if postgres_ready else "unavailable",
        redis="ok" if redis_ready else "unavailable",
    )
