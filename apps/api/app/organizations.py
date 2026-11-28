from uuid import UUID

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import Uuid, bindparam, text

from app.access import ActiveTenant, Permission
from app.identity import Database

router = APIRouter(prefix="/api/v1/organizations")


class OrganizationProfile(BaseModel):
    name: str
    currency: str
    address: str | None
    email: str | None
    phone: str | None


@router.get("/{organization_id}")
def organization_profile(
    organization_id: UUID, tenant: ActiveTenant, db: Database, response: Response
) -> OrganizationProfile:
    if organization_id != tenant.organization_id:
        raise HTTPException(404, "Organization not found.")
    tenant.require(Permission.MANAGE_ORGANIZATION)
    profile = (
        db.execute(
            text("""
            SELECT name, currency, address, email, phone
            FROM organizations WHERE id = :id AND status = 'active'
        """).bindparams(bindparam("id", type_=Uuid())),
            {"id": tenant.organization_id},
        )
        .mappings()
        .one_or_none()
    )
    if profile is None:
        raise HTTPException(404, "Organization not found.")
    response.headers["Cache-Control"] = "no-store"
    return OrganizationProfile.model_validate(profile)
