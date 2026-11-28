import os
from decimal import Decimal
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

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
