from datetime import date
from uuid import UUID

from fastapi import APIRouter

from app.access import ActiveTenant
from app.identity import Database
from app.services import inventory as service
from app.services.inventory import ITEM as ITEM
from app.services.inventory import PAGE_SIZE as PAGE_SIZE
from app.services.inventory import SCOPE as SCOPE
from app.services.inventory import MovementType as MovementType
from app.services.inventory import Offset as Offset
from app.services.inventory import Search as Search
from app.services.inventory import page as page
from app.services.inventory import reconcile_inventory as reconcile_inventory

router = APIRouter(prefix="/api/v1/inventory", tags=["inventory"])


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
    return service.balances(
        tenant, db, warehouse_id, product_id, warehouse, product, offset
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
    return service.movements(
        tenant,
        db,
        warehouse_id,
        product_id,
        warehouse,
        product,
        movement_type,
        start,
        end,
        offset,
    )
