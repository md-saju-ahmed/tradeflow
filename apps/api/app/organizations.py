from uuid import UUID

from fastapi import APIRouter, Response

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.schemas.organizations import OrganizationChoice as OrganizationChoice
from app.schemas.organizations import OrganizationProfile as OrganizationProfile
from app.schemas.organizations import OrganizationUpdate as OrganizationUpdate
from app.schemas.organizations import SwitchOrganization as SwitchOrganization
from app.services import organizations as service
from app.services.organizations import HAS_ORDERS as HAS_ORDERS

router = APIRouter(prefix="/api/v1/organizations")


@router.get("/choices")
def organization_choices(
    user: Principal, db: Database, response: Response
) -> list[OrganizationChoice]:
    return service.organization_choices(user, db, response)


@router.post("/switch", status_code=204, dependencies=[Mutation])
def switch_organization(
    data: SwitchOrganization, user: Principal, db: Database
) -> None:
    return service.switch_organization(data, user, db)


@router.get("/{organization_id}")
def organization_profile(
    organization_id: UUID, tenant: ActiveTenant, db: Database, response: Response
) -> OrganizationProfile:
    return service.organization_profile(organization_id, tenant, db, response)


@router.put("/{organization_id}", status_code=204, dependencies=[Mutation])
def update_organization(
    organization_id: UUID,
    data: OrganizationUpdate,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    return service.update_organization(organization_id, data, tenant, user, db)
