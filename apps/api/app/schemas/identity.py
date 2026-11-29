from typing import Annotated

from pydantic import BaseModel, EmailStr, Field, StringConstraints

Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
Password = Annotated[str, Field(min_length=12, max_length=128)]


class Credentials(BaseModel):
    email: EmailStr
    password: Annotated[str, Field(min_length=1, max_length=128)]


class Registration(Credentials):
    name: Name
    password: Password


class OrganizationInput(BaseModel):
    name: Name
    currency: Annotated[str, StringConstraints(pattern="^[A-Z]{3}$")]


class ResetRequest(BaseModel):
    email: EmailStr


class ResetPassword(BaseModel):
    token: Annotated[
        str, StringConstraints(min_length=43, max_length=43, pattern="^[A-Za-z0-9_-]+$")
    ]
    password: Password


class AccountInput(BaseModel):
    name: Name


class PasswordChange(BaseModel):
    current_password: Annotated[str, Field(min_length=1, max_length=128)]
    password: Password
