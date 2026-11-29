from uuid import UUID

from fastapi import APIRouter, Request, Response

from app.access import ActiveTenant
from app.identity import Database, Mutation, Principal
from app.schemas.team import InvitationInput as InvitationInput
from app.schemas.team import InvitationToken as InvitationToken
from app.schemas.team import MemberUpdate as MemberUpdate
from app.schemas.team import TokenInput as TokenInput
from app.services import team as service
from app.services.team import PAGE_SIZE as PAGE_SIZE
from app.services.team import PENDING as PENDING
from app.services.team import Offset as Offset

router = APIRouter(prefix="/api/v1")


@router.patch("/members/{member_id}", status_code=204, dependencies=[Mutation])
def update_member(
    member_id: UUID,
    data: MemberUpdate,
    tenant: ActiveTenant,
    user: Principal,
    db: Database,
) -> None:
    return service.update_member(member_id, data, tenant, user, db)


@router.get("/members")
def list_members(tenant: ActiveTenant, db: Database, offset: Offset = 0) -> dict:
    return service.list_members(tenant, db, offset)


@router.get("/invitations")
def list_invitations(tenant: ActiveTenant, db: Database, offset: Offset = 0) -> dict:
    return service.list_invitations(tenant, db, offset)


@router.post("/invitations", status_code=201, dependencies=[Mutation])
def create_invitation(
    data: InvitationInput, request: Request, tenant: ActiveTenant, user: Principal
) -> dict:
    return service.create_invitation(data, request, tenant, user)


@router.post("/invitations/preview")
def preview_invitation(data: TokenInput, db: Database, response: Response) -> dict:
    return service.preview_invitation(data, db, response)


@router.post("/invitations/accept", status_code=204, dependencies=[Mutation])
def accept_invitation(data: TokenInput, user: Principal, db: Database) -> None:
    return service.accept_invitation(data, user, db)


@router.delete("/invitations/{invitation_id}", status_code=204, dependencies=[Mutation])
def revoke_invitation(
    invitation_id: UUID, tenant: ActiveTenant, user: Principal, db: Database
) -> None:
    return service.revoke_invitation(invitation_id, tenant, user, db)
