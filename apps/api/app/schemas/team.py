from typing import Annotated, Literal

from pydantic import BaseModel, EmailStr, StringConstraints

from app.access import Role

InvitationToken = Annotated[str, StringConstraints(pattern="^[A-Za-z0-9_-]{43}$")]


class InvitationInput(BaseModel):
    email: EmailStr
    role: Role


class TokenInput(BaseModel):
    token: InvitationToken


class MemberUpdate(BaseModel):
    role: Role | None = None
    status: Literal["active", "inactive"] | None = None
