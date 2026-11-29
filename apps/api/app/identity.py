from fastapi import APIRouter, Request, Response

from app.errors import ApiError
from app.schemas.identity import AccountInput as AccountInput
from app.schemas.identity import Credentials as Credentials
from app.schemas.identity import Name as Name
from app.schemas.identity import OrganizationInput as OrganizationInput
from app.schemas.identity import Password as Password
from app.schemas.identity import PasswordChange as PasswordChange
from app.schemas.identity import Registration as Registration
from app.schemas.identity import ResetPassword as ResetPassword
from app.schemas.identity import ResetRequest as ResetRequest
from app.services import identity as service
from app.services.identity import COOKIE as COOKIE
from app.services.identity import SESSION_TTL as SESSION_TTL
from app.services.identity import Database as Database
from app.services.identity import Mutation as Mutation
from app.services.identity import Principal as Principal
from app.services.identity import dummy_hash as dummy_hash
from app.services.identity import hasher as hasher
from app.services.identity import issue_session as issue_session
from app.services.identity import limit as limit
from app.services.identity import principal as principal
from app.services.identity import replace_password as replace_password
from app.services.identity import require_origin as require_origin
from app.services.identity import token_hash as token_hash
from app.services.identity import verify_password as verify_password

router = APIRouter(
    prefix="/api/v1",
    responses={422: {"model": ApiError, "description": "Request validation failed"}},
)


@router.post("/auth/register", status_code=201, dependencies=[Mutation])
def register(
    data: Registration, request: Request, response: Response, db: Database
) -> dict:
    return service.register(data, request, response, db)


@router.post("/auth/login", dependencies=[Mutation])
def login(
    data: Credentials, request: Request, response: Response, db: Database
) -> dict:
    return service.login(data, request, response, db)


@router.post("/auth/logout", status_code=204, dependencies=[Mutation])
def logout(response: Response, db: Database, user: Principal) -> None:
    return service.logout(response, db, user)


@router.get("/auth/me")
def account(response: Response, user: Principal) -> dict:
    return service.account(response, user)


@router.post("/organizations", status_code=201, dependencies=[Mutation])
def onboard(data: OrganizationInput, db: Database, user: Principal) -> dict:
    return service.onboard(data, db, user)


@router.post("/auth/forgot-password", status_code=202, dependencies=[Mutation])
def forgot_password(data: ResetRequest, request: Request) -> dict:
    return service.forgot_password(data, request)


@router.post("/auth/reset-password", status_code=204, dependencies=[Mutation])
def reset_password(data: ResetPassword, response: Response, db: Database) -> None:
    return service.reset_password(data, response, db)


@router.patch("/auth/me", dependencies=[Mutation])
def update_account(data: AccountInput, db: Database, user: Principal) -> dict:
    return service.update_account(data, db, user)


@router.post("/auth/change-password", status_code=204, dependencies=[Mutation])
def change_password(
    data: PasswordChange, response: Response, db: Database, user: Principal
) -> None:
    return service.change_password(data, response, db, user)
