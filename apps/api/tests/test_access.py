from collections.abc import Iterator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, create_engine, text
from sqlalchemy.pool import StaticPool

from app.access import PERMISSIONS, Permission, Role, permits, permits_invitation
from app.db import transaction
from app.identity import principal
from app.main import app


def test_every_permission_has_a_role_assignment() -> None:
    assert set(PERMISSIONS) == set(Permission)
    assert all(permits(Role.OWNER, permission) for permission in Permission)
    assert not permits(Role.WAREHOUSE_STAFF, Permission.VIEW_SALES_FINANCIALS)
    assert not permits(Role.WAREHOUSE_STAFF, Permission.VIEW_PURCHASE_FINANCIALS)
    assert permits(Role.WAREHOUSE_STAFF, Permission.RECEIVE_PURCHASES)
    assert permits(Role.SALES_STAFF, Permission.VIEW_SALES_FINANCIALS)
    assert not permits(Role.SALES_STAFF, Permission.VIEW_PURCHASES)


@pytest.mark.parametrize("target", list(Role))
def test_manager_invitation_scope(target: Role) -> None:
    assert permits_invitation(Role.MANAGER, target) == (
        target in (Role.SALES_STAFF, Role.WAREHOUSE_STAFF)
    )
    assert permits_invitation(Role.OWNER, target)
    assert not permits_invitation(Role.SALES_STAFF, target)
    assert not permits_invitation(Role.WAREHOUSE_STAFF, target)


@pytest.fixture
def organizations(monkeypatch: pytest.MonkeyPatch):
    database = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    own_id, other_id = uuid4(), uuid4()
    with database.begin() as connection:
        connection.execute(text("""
                CREATE TABLE organizations (
                    id char(32) PRIMARY KEY, name text, currency text, status text,
                    address text, email text, phone text
                )
            """))
        for table in ("purchase_orders", "sales_orders"):
            connection.execute(text(f"CREATE TABLE {table} (organization_id char(32))"))
        connection.execute(
            text("""
                INSERT INTO organizations (id, name, currency, status)
                VALUES (:id, :name, 'USD', 'active')
            """),
            [{"id": own_id.hex, "name": "Own"}, {"id": other_id.hex, "name": "Other"}],
        )

    def test_transaction() -> Iterator[Connection]:
        with database.begin() as connection:
            yield connection

    monkeypatch.setitem(app.dependency_overrides, transaction, test_transaction)
    try:
        yield own_id, other_id
    finally:
        database.dispose()


def test_organization_profile_requires_authentication(organizations) -> None:
    own_id, _ = organizations
    with TestClient(app) as client:
        response = client.get(f"/api/v1/organizations/{own_id}")
    assert response.status_code == 401


@pytest.mark.parametrize(
    ("role", "status"),
    [
        (Role.OWNER, 200),
        (Role.MANAGER, 403),
        (Role.SALES_STAFF, 403),
        (Role.WAREHOUSE_STAFF, 403),
        (None, 403),
    ],
)
def test_organization_profile_checks_permission_and_tenant(
    organizations, monkeypatch: pytest.MonkeyPatch, role: Role | None, status: int
) -> None:
    own_id, other_id = organizations
    monkeypatch.setitem(
        app.dependency_overrides,
        principal,
        lambda: {"organization_id": own_id if role else None, "role": role},
    )
    with TestClient(app) as client:
        own = client.get(f"/api/v1/organizations/{own_id}")
        other = client.get(f"/api/v1/organizations/{other_id}")
        missing = client.get(f"/api/v1/organizations/{uuid4()}")

    assert own.status_code == status
    if role == Role.OWNER:
        assert own.json()["name"] == "Own"
        assert own.headers["Cache-Control"] == "no-store"
    assert other.status_code == missing.status_code == (404 if role else 403)
    assert other.json()["error"]["code"] == missing.json()["error"]["code"]
    assert "Other" not in other.text
