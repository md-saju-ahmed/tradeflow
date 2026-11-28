import os
from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

from app import adjustments, transfers
from app.access import Role, Tenant
from app.inventory import reconcile_inventory


@pytest.fixture
def stock():
    url = os.getenv("INVENTORY_TEST_DATABASE_URL")
    if not url:
        pytest.skip(
            "Set INVENTORY_TEST_DATABASE_URL to a migrated PostgreSQL test database."
        )
    engine = create_engine(url)
    values = {key: uuid4() for key in ("org", "warehouse", "product", "unit", "actor")}
    try:
        with engine.connect() as db:
            for query in (
                "INSERT INTO users (id, name, email, password_hash) VALUES (:actor, 'Tester', :email, 'fixture')",
                "INSERT INTO organizations (id, name, currency) VALUES (:org, 'Inventory fixture', 'USD')",
                "INSERT INTO warehouses (id, organization_id, name, code) VALUES (:warehouse, :org, 'Test warehouse', 'TEST')",
                "INSERT INTO units_of_measure (id, organization_id, name) VALUES (:unit, :org, 'Each')",
                """
                INSERT INTO products (id, organization_id, name, sku, unit_id, cost_price, selling_price)
                VALUES (:product, :org, 'Test product', 'TEST', :unit, 0, 0)
                """,
            ):
                db.execute(
                    text(query), {**values, "email": f"{values['actor']}@example.com"}
                )
            yield db, values
    finally:
        engine.dispose()


def append(db, values, kind, on_hand, reserved):
    db.execute(
        text("""
            INSERT INTO inventory_movements
                (id, organization_id, warehouse_id, product_id, actor_id, movement_type,
                 on_hand_delta, reserved_delta, source_type, source_id)
            VALUES (:id, :org, :warehouse, :product, :actor, :kind,
                    :on_hand, :reserved, 'fixture', :source)
        """),
        {
            **values,
            "id": uuid4(),
            "kind": kind,
            "on_hand": Decimal(on_hand),
            "reserved": Decimal(reserved),
            "source": uuid4(),
        },
    )


def test_inventory_reconciles_and_detects_mismatch(stock) -> None:
    db, values = stock
    append(db, values, "receipt", "12.1250", "0")
    append(db, values, "reservation", "0", "5.7500")
    append(db, values, "fulfillment", "-2.2500", "-2.2500")
    append(db, values, "release", "0", "-0.5000")
    quantities = db.execute(
        text("""
            SELECT on_hand_quantity, reserved_quantity, available_quantity
            FROM inventory_balances WHERE organization_id = :org
        """),
        values,
    ).one()
    assert quantities == (Decimal("9.8750"), Decimal("3.0000"), Decimal("6.8750"))
    assert reconcile_inventory(db, values["org"]) == []

    db.execute(
        text(
            "UPDATE inventory_balances SET reserved_quantity = 2 WHERE organization_id = :org"
        ),
        values,
    )
    mismatch = reconcile_inventory(db, values["org"])
    assert len(mismatch) == 1
    assert mismatch[0]["ledger_reserved"] == Decimal("3.0000")
    assert mismatch[0]["balance_reserved"] == Decimal("2.0000")
    db.execute(
        text("DELETE FROM inventory_balances WHERE organization_id = :org"), values
    )
    assert reconcile_inventory(db, values["org"])[0]["balance_on_hand"] is None


def test_inventory_is_append_only_and_rejects_overselling(stock) -> None:
    db, values = stock
    append(db, values, "receipt", "4", "0")
    for sql in (
        "UPDATE inventory_movements SET reason = 'changed' WHERE organization_id = :org",
        "DELETE FROM inventory_movements WHERE organization_id = :org",
        "TRUNCATE inventory_movements",
    ):
        with pytest.raises(IntegrityError), db.begin_nested():
            db.execute(text(sql), values)
    with pytest.raises(IntegrityError), db.begin_nested():
        append(db, values, "reservation", "0", "4.0001")
    assert (
        db.execute(
            text(
                "SELECT count(*) FROM inventory_movements WHERE organization_id = :org"
            ),
            values,
        ).scalar_one()
        == 1
    )
    assert reconcile_inventory(db, values["org"]) == []


def test_adjustment_requires_reason_and_nonzero_delta() -> None:
    target = {"warehouse_id": uuid4(), "product_id": uuid4()}
    with pytest.raises(ValidationError):
        adjustments.AdjustmentInput(**target, quantity_delta="1", reason="  ")
    with pytest.raises(ValidationError):
        adjustments.AdjustmentInput(**target, quantity_delta="0", reason="Count")


def test_adjustment_replays_and_rolls_back_invalid_changes(stock) -> None:
    db, values = stock
    target = {"warehouse_id": values["warehouse"], "product_id": values["product"]}
    tenant = Tenant(values["org"], Role.WAREHOUSE_STAFF)
    actor = {"id": values["actor"]}
    key = uuid4()
    data = adjustments.AdjustmentInput(**target, quantity_delta="4.125", reason="Count")
    accepted = adjustments.create_adjustment(data, tenant, actor, db, key)
    duplicate = adjustments.AdjustmentInput(
        **target, quantity_delta="4.1250", reason=" Count "
    )
    assert adjustments.create_adjustment(duplicate, tenant, actor, db, key) == accepted
    different = adjustments.AdjustmentInput(
        **target, quantity_delta="2", reason="Count"
    )
    with pytest.raises(HTTPException) as conflict:
        adjustments.create_adjustment(different, tenant, actor, db, key)
    assert conflict.value.status_code == 409
    invalid = adjustments.AdjustmentInput(**target, quantity_delta="-5", reason="Count")
    with pytest.raises(HTTPException) as insufficient, db.begin_nested():
        adjustments.create_adjustment(invalid, tenant, actor, db, uuid4())
    assert insufficient.value.status_code == 409
    for table in ("inventory_movements", "audit_logs", "idempotency_records"):
        assert (
            db.execute(
                text(f"SELECT count(*) FROM {table} WHERE organization_id = :org"),
                values,
            ).scalar_one()
            == 1
        )
    assert reconcile_inventory(db, values["org"]) == []


def test_adjustment_rolls_back_if_audit_write_fails(stock, monkeypatch) -> None:
    db, values = stock
    tenant = Tenant(values["org"], Role.OWNER)
    data = adjustments.AdjustmentInput(
        warehouse_id=values["warehouse"],
        product_id=values["product"],
        quantity_delta="1",
        reason="Count",
    )

    def fail_audit(*args, **kwargs):
        raise RuntimeError("Audit write failed")

    monkeypatch.setattr(adjustments, "record_audit", fail_audit)
    with pytest.raises(RuntimeError, match="Audit write failed"), db.begin_nested():
        adjustments.create_adjustment(
            data, tenant, {"id": values["actor"]}, db, uuid4()
        )
    for table in (
        "inventory_movements",
        "inventory_balances",
        "audit_logs",
        "idempotency_records",
    ):
        assert (
            db.execute(
                text(f"SELECT count(*) FROM {table} WHERE organization_id = :org"),
                values,
            ).scalar_one()
            == 0
        )


def test_transfer_moves_only_available_stock_and_reconciles(stock) -> None:
    db, values = stock
    destination = uuid4()
    db.execute(
        text(
            "INSERT INTO warehouses (id, organization_id, name, code) VALUES (:destination, :org, 'Destination', 'DEST')"
        ),
        {**values, "destination": destination},
    )
    append(db, values, "receipt", "10", "0")
    append(db, values, "reservation", "0", "3.25")
    tenant = Tenant(values["org"], Role.WAREHOUSE_STAFF)
    actor = {"id": values["actor"]}
    target = {
        "source_warehouse_id": values["warehouse"],
        "destination_warehouse_id": destination,
        "product_id": values["product"],
    }
    with pytest.raises(HTTPException) as error, db.begin_nested():
        transfers.create_transfer(
            transfers.TransferInput(**target, quantity="6.7501"),
            tenant,
            actor,
            db,
            uuid4(),
        )
    assert error.value.status_code == 409
    key = uuid4()
    data = transfers.TransferInput(**target, quantity="6.75")
    result = transfers.create_transfer(data, tenant, actor, db, key)
    assert (
        transfers.create_transfer(
            transfers.TransferInput(**target, quantity="6.7500"), tenant, actor, db, key
        )
        == result
    )
    rows = db.execute(
        text("""
            SELECT movement_type, warehouse_id, on_hand_delta, reserved_delta
            FROM inventory_movements WHERE organization_id = :org AND source_id = :transfer
            ORDER BY on_hand_delta
        """),
        {**values, "transfer": result["id"]},
    ).all()
    assert rows == [
        ("transfer_out", values["warehouse"], Decimal("-6.75"), Decimal(0)),
        ("transfer_in", destination, Decimal("6.75"), Decimal(0)),
    ]
    assert (
        db.execute(
            text(
                "SELECT available_quantity FROM inventory_balances WHERE organization_id = :org AND warehouse_id = :warehouse"
            ),
            values,
        ).scalar_one()
        == 0
    )
    assert (
        db.execute(
            text(
                "SELECT count(*) FROM audit_logs WHERE organization_id = :org AND action = 'stock.transferred'"
            ),
            values,
        ).scalar_one()
        == 1
    )
    assert reconcile_inventory(db, values["org"]) == []
