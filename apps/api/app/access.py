from dataclasses import dataclass
from enum import StrEnum, auto
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException

from app.identity import Principal


class Role(StrEnum):
    OWNER = "owner"
    MANAGER = "manager"
    SALES_STAFF = "sales_staff"
    WAREHOUSE_STAFF = "warehouse_staff"


class Permission(StrEnum):
    VIEW_WORKSPACE = auto()
    VIEW_INVENTORY_COST = auto()
    MANAGE_CATALOG = auto()
    MANAGE_SALES = auto()
    VIEW_SALES = auto()
    VIEW_SALES_FINANCIALS = auto()
    MANAGE_PURCHASES = auto()
    VIEW_PURCHASES = auto()
    VIEW_PURCHASE_FINANCIALS = auto()
    RECEIVE_PURCHASES = auto()
    FULFILL_SALES = auto()
    MANAGE_STOCK = auto()
    CONFIGURE_LOW_STOCK = auto()
    VIEW_LOW_STOCK_REPORT = auto()
    MANAGE_INVOICES = auto()
    VOID_INVOICES = auto()
    VIEW_BUSINESS_REPORTS = auto()
    VIEW_TEAM = auto()
    MANAGE_INVITATIONS = auto()
    MANAGE_MEMBERS = auto()
    MANAGE_ORGANIZATION = auto()
    VIEW_AUDIT_LOG = auto()


ALL = frozenset(Role)
MANAGEMENT = frozenset((Role.OWNER, Role.MANAGER))
SALES = MANAGEMENT | {Role.SALES_STAFF}
WAREHOUSE = MANAGEMENT | {Role.WAREHOUSE_STAFF}
OWNER = frozenset((Role.OWNER,))

PERMISSIONS = {
    Permission.VIEW_WORKSPACE: ALL,
    Permission.VIEW_INVENTORY_COST: MANAGEMENT,
    Permission.MANAGE_CATALOG: MANAGEMENT,
    Permission.MANAGE_SALES: SALES,
    Permission.VIEW_SALES: ALL,
    Permission.VIEW_SALES_FINANCIALS: SALES,
    Permission.MANAGE_PURCHASES: MANAGEMENT,
    Permission.VIEW_PURCHASES: WAREHOUSE,
    Permission.VIEW_PURCHASE_FINANCIALS: MANAGEMENT,
    Permission.RECEIVE_PURCHASES: WAREHOUSE,
    Permission.FULFILL_SALES: WAREHOUSE,
    Permission.MANAGE_STOCK: WAREHOUSE,
    Permission.CONFIGURE_LOW_STOCK: MANAGEMENT,
    Permission.VIEW_LOW_STOCK_REPORT: WAREHOUSE,
    Permission.MANAGE_INVOICES: SALES,
    Permission.VOID_INVOICES: MANAGEMENT,
    Permission.VIEW_BUSINESS_REPORTS: MANAGEMENT,
    Permission.VIEW_TEAM: MANAGEMENT,
    Permission.MANAGE_INVITATIONS: MANAGEMENT,
    Permission.MANAGE_MEMBERS: OWNER,
    Permission.MANAGE_ORGANIZATION: OWNER,
    Permission.VIEW_AUDIT_LOG: OWNER,
}


def permits(role: Role, permission: Permission) -> bool:
    return role in PERMISSIONS[permission]


def permits_invitation(role: Role, target_role: Role) -> bool:
    return permits(role, Permission.MANAGE_INVITATIONS) and (
        role == Role.OWNER or target_role in (Role.SALES_STAFF, Role.WAREHOUSE_STAFF)
    )


@dataclass(frozen=True)
class Tenant:
    organization_id: UUID
    role: Role

    def require(self, permission: Permission) -> None:
        if not permits(self.role, permission):
            raise HTTPException(403, "You do not have permission for this operation.")


def active_tenant(user: Principal) -> Tenant:
    if user["organization_id"] is None or user["role"] is None:
        raise HTTPException(403, "An active organization membership is required.")
    return Tenant(user["organization_id"], Role(user["role"]))


ActiveTenant = Annotated[Tenant, Depends(active_tenant)]
