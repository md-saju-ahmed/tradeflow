from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, EmailStr, StringConstraints, field_validator

from app.access import Role
from app.schemas.identity import OrganizationInput


class OrganizationProfile(BaseModel):
    name: str
    currency: str
    address: str | None
    email: str | None
    phone: str | None
    currency_locked: bool


class OrganizationUpdate(OrganizationInput):
    address: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] | None
    ) = None
    email: EmailStr | None = None
    phone: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None
    ) = None

    @field_validator("address", "email", "phone", mode="before")
    @classmethod
    def blank_as_none(cls, value):
        return value.strip() or None if isinstance(value, str) else value


class OrganizationChoice(BaseModel):
    id: UUID
    name: str
    role: Role


class SwitchOrganization(BaseModel):
    organization_id: UUID
