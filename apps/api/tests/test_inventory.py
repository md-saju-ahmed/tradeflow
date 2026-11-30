import csv
import os
from datetime import date
from decimal import Decimal
from io import BytesIO, StringIO
from urllib.error import HTTPError
from uuid import uuid4

import pytest
from fastapi import HTTPException, Response
from pydantic import ValidationError
from pypdf import PdfReader
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError, IntegrityError

from app import (
    adjustments,
    audit_log,
    fulfillment,
    inventory,
    invoices,
    notifications,
    organizations,
    purchases,
    receipts,
    report_exports,
    reports,
    sales,
    transfers,
    worker,
)
from app.access import Role, Tenant
from app.inventory import reconcile_inventory
from app.services import adjustments as adjustment_service
from app.services import report_exports as export_service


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


def test_reports_match_persisted_transactions(stock) -> None:
    db, values = stock
    params = {
        **values,
        **{
            key: uuid4()
            for key in (
                "customer",
                "supplier",
                "sale",
                "next_sale",
                "purchase",
                "line",
                "receipt",
            )
        },
    }
    for query in (
        "INSERT INTO customers (id, organization_id, name) VALUES (:customer, :org, 'Customer')",
        "INSERT INTO suppliers (id, organization_id, name) VALUES (:supplier, :org, 'Supplier')",
        """
        INSERT INTO sales_orders (id, organization_id, customer_id, warehouse_id,
            created_by, order_number, currency, status, created_at)
        VALUES (:sale, :org, :customer, :warehouse, :actor, 1, 'USD', 'fulfilled', '2026-01-07T00:00:00Z'),
               (:next_sale, :org, :customer, :warehouse, :actor, 2, 'EUR', 'fulfilled', '2026-01-08T00:00:00Z')
        """,
        """
        INSERT INTO purchase_orders (id, organization_id, supplier_id, warehouse_id,
            created_by, order_number, currency, status, created_at)
        VALUES (:purchase, :org, :supplier, :warehouse, :actor, 1, 'USD', 'partially_received', '2026-01-07T00:00:00Z')
        """,
        """
        INSERT INTO purchase_order_items (id, organization_id, purchase_order_id, product_id, position,
            ordered_quantity, received_quantity, unit_cost)
        VALUES (:line, :org, :purchase, :product, 1, 10, 3.5, 4)
        """,
        """
        INSERT INTO purchase_receipts (id, organization_id, purchase_order_id, received_by, created_at)
        VALUES (:receipt, :org, :purchase, :actor, '2026-01-07T23:59:59Z')
        """,
        """
        INSERT INTO purchase_receipt_items (organization_id, purchase_order_id, receipt_id,
            purchase_order_item_id, accepted_quantity, unit_cost)
        VALUES (:org, :purchase, :receipt, :line, 3.5, 4)
        """,
        "UPDATE products SET cost_price = 5 WHERE organization_id = :org AND id = :product",
    ):
        db.execute(text(query), params)
    for number, order, voided, issued, currency in (
        (1, "sale", None, "2026-01-07T00:00:00Z", "USD"),
        (2, "sale", "2026-01-07T12:00:00Z", "2026-01-07T10:00:00Z", "USD"),
        (3, "next_sale", None, "2026-01-08T00:00:00Z", "EUR"),
    ):
        db.execute(
            text("""
                INSERT INTO invoices (id, organization_id, sales_order_id, invoice_number, issued_by,
                    issued_at, currency, total, voided_at, snapshot)
                VALUES (:id, :org, :order, :number, :actor, :issued, :currency, 12.5, :voided,
                    '{"customer": {"name": "Issued customer"}}')
            """),
            {
                **params,
                "id": uuid4(),
                "order": params[order],
                "number": number,
                "issued": issued,
                "voided": voided,
                "currency": currency,
            },
        )
    append(db, values, "receipt", "7", "0")
    append(db, values, "reservation", "0", "4")
    owner = Tenant(values["org"], Role.OWNER)
    manager = Tenant(values["org"], Role.MANAGER)
    seller = Tenant(values["org"], Role.SALES_STAFF)
    warehouse = Tenant(values["org"], Role.WAREHOUSE_STAFF)
    response = Response()
    dates = reports.report_dates(date(2026, 1, 7), date(2026, 1, 7))
    sold = reports.sales_report(owner, db, response, dates)
    assert response.headers["Cache-Control"] == "no-store"
    assert sold["totals"] == [{"currency": "USD", "count": 1, "total": "12.50000000"}]
    assert sold["trend"] == [
        {"day": "2026-01-07", "currency": "USD", "total": "12.50000000"}
    ]
    assert sold["items"][0]["contact"] == "Issued customer"
    all_sales = reports.sales_report(owner, db, response, reports.report_dates())
    assert [item["currency"] for item in all_sales["totals"]] == ["EUR", "USD"]
    assert [item["number"] for item in all_sales["items"]] == [3, 1]
    purchased = reports.purchases_report(manager, db, response, dates)
    assert purchased["totals"] == [
        {"currency": "USD", "count": 1, "total": "14.00000000"}
    ]
    assert purchased["items"][0]["source_id"] == str(params["purchase"])
    for kind, expected in (("sales", "12.50000000"), ("purchases", "14.00000000")):
        exported = report_exports.generate_csv(
            db, owner.organization_id, report_exports.ExportInput(kind=kind, **dates)
        )
        entries = list(csv.DictReader(StringIO(exported.decode("utf-8"))))
        assert len(entries) == 1
        assert entries[0]["Total"] == expected
    earlier = reports.report_dates(end=date(2026, 1, 6))
    assert reports.purchases_report(owner, db, response, earlier)["items"] == []
    with pytest.raises(HTTPException, match="start date"):
        reports.report_dates(date(2026, 1, 8), date(2026, 1, 7))
    valuation = reports.valuation_report(owner, db, response, warehouse="TEST")
    assert valuation["total"] == valuation["items"][0]["value"] == "35.00000000"
    exported = report_exports.generate_csv(
        db,
        owner.organization_id,
        report_exports.ExportInput(kind="inventory-valuation", warehouse="TEST"),
    )
    assert (
        next(csv.DictReader(StringIO(exported.decode("utf-8"))))["Estimated value"]
        == "35.00000000"
    )
    assert (
        reports.valuation_report(owner, db, response, category="missing")["items"] == []
    )

    result = reports.dashboard(owner, db, response, dates)
    assert result["sales"] == [{"currency": "USD", "total": "12.50000000"}]
    assert result["purchases"] == [{"currency": "USD", "total": "14.00000000"}]
    assert result["valuation"]["total"] == "35.00000000"
    assert result["sales_orders"] == {"count": 1, "pending": 0}
    assert result["purchase_orders"] == {"count": 1, "pending": 1}
    assert "recent_activity" in result
    assert "recent_activity" not in reports.dashboard(manager, db, response, dates)
    assert set(reports.dashboard(seller, db, response, dates)) == {"sales_orders"}
    assert set(reports.dashboard(warehouse, db, response, dates)) == {
        "sales_orders",
        "purchase_orders",
        "low_stock_products",
    }
    for endpoint, tenant, args in (
        (reports.sales_report, seller, (dates,)),
        (reports.purchases_report, warehouse, (dates,)),
        (reports.valuation_report, warehouse, ()),
    ):
        with pytest.raises(HTTPException) as denied:
            endpoint(tenant, db, response, *args)
        assert denied.value.status_code == 403
    other = Tenant(uuid4(), Role.OWNER)
    assert reports.sales_report(other, db, response, dates)["items"] == []
    assert reports.purchases_report(other, db, response, dates)["items"] == []


def test_warehouse_thresholds_use_available_stock(stock) -> None:
    db, values = stock
    owner = Tenant(values["org"], Role.OWNER)
    manager = Tenant(values["org"], Role.MANAGER)
    viewer = Tenant(values["org"], Role.WAREHOUSE_STAFF)
    seller = Tenant(values["org"], Role.SALES_STAFF)
    actor = {"id": values["actor"]}
    warehouse, product = values["warehouse"], values["product"]
    response = Response()
    append(db, values, "receipt", "8", "0")
    append(db, values, "reservation", "0", "5")
    second = uuid4()
    db.execute(
        text(
            "INSERT INTO warehouses (id, organization_id, name, code) VALUES (:id, :org, 'No balance', 'EMPTY')"
        ),
        {**values, "id": second},
    )
    for amount, target, tenant in (("3", warehouse, owner), ("1", second, manager)):
        reports.set_stock_threshold(
            target, product, reports.ThresholdInput(threshold=amount), tenant, actor, db
        )
    assert [
        row["warehouse_id"]
        for row in reports.low_stock_report(viewer, db, response)["items"]
    ] == [second]
    assert (
        len(reports.low_stock_report(manager, db, response, configured=True)["items"])
        == 2
    )
    threshold = reports.ThresholdInput(threshold="3.0001")
    for _ in range(2):
        reports.set_stock_threshold(warehouse, product, threshold, manager, actor, db)
    first = reports.low_stock_report(
        viewer, db, response, warehouse="TEST", product="TEST"
    )["items"][0]
    assert (first["available"], first["threshold"]) == ("3.0000", "3.0001")
    assert (
        reports.dashboard(viewer, db, response, reports.report_dates())[
            "low_stock_products"
        ]
        == 1
    )
    assert inventory.balances(viewer, db)["items"][0]["low_stock"] is True
    assert inventory.balances(seller, db)["items"][0]["low_stock"] is None
    with pytest.raises(HTTPException) as denied_write:
        reports.set_stock_threshold(warehouse, product, threshold, viewer, actor, db)
    assert denied_write.value.status_code == 403
    with pytest.raises(HTTPException) as denied_report:
        reports.low_stock_report(seller, db, response)
    assert denied_report.value.status_code == 403
    with pytest.raises(HTTPException) as denied_configured:
        reports.low_stock_report(viewer, db, response, configured=True)
    assert denied_configured.value.status_code == 403
    other = Tenant(uuid4(), Role.OWNER)
    with pytest.raises(HTTPException) as missing:
        reports.set_stock_threshold(warehouse, product, threshold, other, actor, db)
    assert missing.value.status_code == 404
    assert reports.low_stock_report(other, db, response)["items"] == []
    assert (
        db.execute(
            text(
                "SELECT count(*) FROM audit_logs WHERE organization_id = :org AND action = 'stock_threshold.set'"
            ),
            values,
        ).scalar_one()
        == 3
    )


def test_private_report_export_lifecycle_and_expiry(stock, monkeypatch) -> None:
    db, values = stock
    owner = Tenant(values["org"], Role.OWNER)
    warehouse = Tenant(values["org"], Role.WAREHOUSE_STAFF)
    actor = {"id": values["actor"]}
    data = report_exports.ExportInput(kind="low-stock", warehouse=" test ")
    response = Response()
    db.execute(
        text("""
            INSERT INTO memberships (id, organization_id, user_id, role)
            VALUES (:id, :org, :actor, 'warehouse_staff')
        """),
        {**values, "id": uuid4()},
    )
    db.execute(
        text(
            "UPDATE products SET name = ' =1+1', sku = 'TEST,SKU' WHERE id = :product"
        ),
        values,
    )
    reports.set_stock_threshold(
        values["warehouse"],
        values["product"],
        reports.ThresholdInput(threshold="1"),
        owner,
        actor,
        db,
    )
    with pytest.raises(HTTPException) as denied:
        report_exports.request_export(
            report_exports.ExportInput(kind="sales"),
            warehouse,
            actor,
            db,
            uuid4(),
            response,
        )
    assert denied.value.status_code == 403
    with pytest.raises(ValidationError):
        report_exports.ExportInput(kind="sales", warehouse="TEST")
    key = uuid4()
    requested = report_exports.request_export(data, warehouse, actor, db, key, response)
    export_id = requested["id"]
    assert requested["status"] == "processing"
    assert (
        report_exports.request_export(data, warehouse, actor, db, key, response)
        == requested
    )
    with pytest.raises(HTTPException) as early:
        report_exports.download_export(export_id, warehouse, actor, db)
    assert early.value.status_code == 409
    report_exports.process_export(db)
    report_exports.process_export(db)
    latest = report_exports.latest_export(data, warehouse, actor, db, response)[
        "export"
    ]
    assert latest["id"] == export_id and latest["status"] == "ready"
    download = report_exports.download_export(export_id, warehouse, actor, db)
    assert (
        download.headers["Content-Disposition"]
        == 'attachment; filename="low-stock.csv"'
    )
    assert download.headers["Cache-Control"] == "no-store"
    row = next(csv.DictReader(StringIO(download.body.decode("utf-8"))))
    assert row["Product"] == "' =1+1"
    assert row["SKU"] == "TEST,SKU"
    assert (row["Available"], row["Threshold"]) == ("0", "1.0000")
    for tenant, user in (
        (Tenant(uuid4(), Role.OWNER), actor),
        (owner, {"id": uuid4()}),
    ):
        with pytest.raises(HTTPException) as hidden:
            report_exports.download_export(export_id, tenant, user, db)
        assert hidden.value.status_code == 404

    blocked = report_exports.request_export(
        data, warehouse, actor, db, uuid4(), response
    )["id"]
    db.execute(
        text(
            "UPDATE memberships SET role = 'sales_staff' WHERE organization_id = :org"
        ),
        values,
    )
    report_exports.process_export(db)
    with pytest.raises(HTTPException) as revoked:
        report_exports.download_export(
            export_id, Tenant(values["org"], Role.SALES_STAFF), actor, db
        )
    assert revoked.value.status_code == 403
    assert (
        report_exports.get_export(blocked, owner, actor, db, response)["status"]
        == "failed"
    )
    db.execute(
        text(
            "UPDATE memberships SET role = 'warehouse_staff' WHERE organization_id = :org"
        ),
        values,
    )
    limited = report_exports.request_export(
        data, warehouse, actor, db, uuid4(), response
    )["id"]
    monkeypatch.setattr(export_service, "MAX_ROWS", 0)
    report_exports.process_export(db)
    assert (
        "exceeds"
        in report_exports.get_export(limited, warehouse, actor, db, response)["error"]
    )
    db.execute(
        text("UPDATE report_exports SET expires_at = now() WHERE id = :id"),
        {"id": export_id},
    )
    db.execute(
        text(
            "UPDATE idempotency_records SET expires_at = now() WHERE request_key = :key"
        ),
        {"key": key},
    )
    with pytest.raises(HTTPException) as expired:
        report_exports.download_export(export_id, warehouse, actor, db)
    assert expired.value.status_code == 410
    report_exports.delete_expired(db)
    assert (
        db.execute(
            text("SELECT count(*) FROM report_exports WHERE organization_id = :org"),
            values,
        ).scalar_one()
        == 2
    )
    assert (
        db.execute(
            text(
                "SELECT count(*) FROM idempotency_records WHERE organization_id = :org"
            ),
            values,
        ).scalar_one()
        == 2
    )
    with pytest.raises(HTTPException) as removed:
        report_exports.get_export(export_id, warehouse, actor, db, response)
    assert removed.value.status_code == 404


def test_low_stock_periods_and_optional_notification_email(stock, monkeypatch) -> None:
    db, values = stock
    org = values["org"]
    owner = Tenant(org, Role.OWNER)
    warehouse = Tenant(org, Role.WAREHOUSE_STAFF)
    seller = Tenant(org, Role.SALES_STAFF)
    actor = {"id": values["actor"]}
    recipient = {"id": uuid4()}
    seller_user = {"id": uuid4()}
    response = Response()
    for user, role in (
        (actor, owner.role),
        (recipient, warehouse.role),
        (seller_user, seller.role),
    ):
        if user != actor:
            db.execute(
                text(
                    "INSERT INTO users (id, name, email, password_hash) VALUES (:id, 'Staff', :email, 'fixture')"
                ),
                {**user, "email": f"{user['id']}@example.com"},
            )
        db.execute(
            text(
                "INSERT INTO memberships (id, organization_id, user_id, role) VALUES (:id, :org, :user, :role)"
            ),
            {"id": uuid4(), "org": org, "user": user["id"], "role": role},
        )
    off = notifications.NotificationPreferences(
        low_stock_email=False, order_email=False
    )
    assert notifications.get_preferences(actor, db, response) == off
    notifications.save_preferences(
        notifications.NotificationPreferences(low_stock_email=True, order_email=False),
        recipient,
        db,
    )
    reports.set_stock_threshold(
        values["warehouse"],
        values["product"],
        reports.ThresholdInput(threshold="10"),
        owner,
        actor,
        db,
    )

    def inbox(tenant, user):
        return notifications.list_notifications(tenant, user, db, response)

    notifications.evaluate_low_stock(db)
    notifications.evaluate_low_stock(db)
    assert inbox(seller, seller_user)["items"] == []
    first = inbox(owner, actor)["items"][0]
    assert inbox(owner, actor)["unread_count"] == 1
    assert inbox(warehouse, recipient)["unread_count"] == 1
    assert response.headers["Cache-Control"] == "no-store"
    with pytest.raises(HTTPException) as hidden:
        notifications.mark_read(first["id"], warehouse, recipient, db)
    assert hidden.value.status_code == 404
    with pytest.raises(HTTPException) as other_tenant:
        notifications.mark_read(first["id"], Tenant(uuid4(), Role.OWNER), actor, db)
    assert other_tenant.value.status_code == 404
    notifications.mark_read(first["id"], owner, actor, db)
    assert inbox(owner, actor)["unread_count"] == 0

    # A recovery and a new shortage can both occur between scheduled evaluations.
    append(db, values, "adjustment", "10", "0")
    append(db, values, "adjustment", "-1", "0")
    notifications.evaluate_low_stock(db)
    assert len(inbox(owner, actor)["items"]) == 2
    assert inbox(warehouse, recipient)["unread_count"] == 2
    sent = []

    def deliver(to, subject, content):
        sent.append((to, subject, content))

    notifications.send_pending_notification(db, deliver)
    assert len(sent) == 1
    assert sent[0][0] == f"{recipient['id']}@example.com"
    assert sent[0][1] == "Stock below threshold"
    notifications.save_preferences(off, recipient, db)
    notifications.send_pending_notification(db, deliver)
    assert len(sent) == 1
    notifications.mark_all_read(warehouse, recipient, db)
    assert inbox(warehouse, recipient)["unread_count"] == 0
    assert inbox(owner, actor)["unread_count"] == 1

    notifications.save_preferences(
        notifications.NotificationPreferences(low_stock_email=False, order_email=True),
        actor,
        db,
    )
    notifications.publish_notification(
        db, org, "purchase", "Purchase order approved", "Ready for receiving."
    )

    monkeypatch.setenv("MAIL_TRANSPORT", "brevo")
    monkeypatch.setenv("BREVO_API_KEY", "private-provider-key")
    monkeypatch.setenv("MAIL_FROM", "sender@example.com")

    def unavailable(*args, **kwargs):
        raise HTTPError(
            "https://api.brevo.com/v3/smtp/email", 503, "Unavailable", {}, None
        )

    monkeypatch.setattr(worker, "urlopen", unavailable)
    notifications.send_pending_notification(db, worker.send_email)
    params = {"org": org, "user": actor["id"]}
    lookup = text("""
        SELECT email_status, email_attempts FROM notifications
        WHERE organization_id = :org AND recipient_id = :user AND kind = 'purchase'
    """)
    assert db.execute(lookup, params).one() == ("pending", 1)
    db.execute(
        text(
            "UPDATE notifications SET next_email_attempt_at = now() WHERE email_status = 'pending' AND organization_id = :org"
        ),
        params,
    )
    notifications.send_pending_notification(db, deliver)
    assert db.execute(lookup, params).one() == ("sent", 2)
    assert sent[-1][1] == "Purchase order approved"
    assert {item["kind"] for item in inbox(seller, seller_user)["items"]} == set()


@pytest.fixture
def low_stock_events(stock):
    db, values = stock
    db.execute(
        text(
            "INSERT INTO memberships (id, organization_id, user_id, role) VALUES (:id, :org, :actor, 'owner')"
        ),
        {**values, "id": uuid4()},
    )
    db.execute(
        text("UPDATE users SET low_stock_email = true WHERE id = :actor"), values
    )
    append(db, values, "receipt", "10", "0")
    reports.set_stock_threshold(
        values["warehouse"],
        values["product"],
        reports.ThresholdInput(threshold="5"),
        Tenant(values["org"], Role.OWNER),
        {"id": values["actor"]},
        db,
    )
    return db, values


def low_stock_count(db, values):
    return db.scalar(
        text(
            "SELECT count(*) FROM notifications WHERE organization_id = :org AND kind = 'low_stock'"
        ),
        values,
    )


def test_stock_events_alert_without_waiting_for_maintenance(low_stock_events):
    db, values = low_stock_events
    owner = Tenant(values["org"], Role.OWNER)
    actor = {"id": values["actor"]}
    target = {"warehouse_id": values["warehouse"], "product_id": values["product"]}
    data = adjustments.AdjustmentInput(**target, quantity_delta="-6", reason="Count")
    key = uuid4()
    adjustments.create_adjustment(data, owner, actor, db, key)
    assert low_stock_count(db, values) == 1
    adjustments.create_adjustment(data, owner, actor, db, key)
    notifications.evaluate_low_stock(db)
    assert low_stock_count(db, values) == 1
    adjustments.create_adjustment(
        adjustments.AdjustmentInput(**target, quantity_delta="6", reason="Recovery"),
        owner,
        actor,
        db,
        uuid4(),
    )
    customer, supplier = uuid4(), uuid4()
    db.execute(
        text(
            "INSERT INTO customers (id, organization_id, name) VALUES (:id, :org, 'Customer')"
        ),
        {**values, "id": customer},
    )
    db.execute(
        text(
            "INSERT INTO suppliers (id, organization_id, name) VALUES (:id, :org, 'Supplier')"
        ),
        {**values, "id": supplier},
    )

    def sale(quantity):
        draft = sales.SalesDraft(
            customer_id=customer,
            warehouse_id=values["warehouse"],
            lines=[
                {
                    "product_id": values["product"],
                    "quantity": quantity,
                    "unit_price": "1",
                }
            ],
        )
        order = sales.create_sale(draft, owner, actor, db, uuid4())["id"]
        sales.confirm_sale(order, owner, actor, db, uuid4())
        return order

    order = sale("6")  # Reservations reduce available stock to 4.
    assert low_stock_count(db, values) == 2
    line = sales.sale_detail(order, owner, db)["lines"][0]["id"]
    fulfillment.fulfill_sale(
        order,
        fulfillment.FulfillmentInput(
            lines=[{"line_id": line, "fulfilled_quantity": "2"}]
        ),
        owner,
        actor,
        db,
        uuid4(),
    )
    assert (
        low_stock_count(db, values) == 2
    )  # Fulfillment leaves availability unchanged.
    fulfillment.cancel_sale(
        order, owner, actor, db, uuid4()
    )  # Available recovers to 8.
    sale("4")
    assert low_stock_count(db, values) == 3
    purchase = purchases.create_purchase(
        purchases.PurchaseDraft(
            supplier_id=supplier,
            warehouse_id=values["warehouse"],
            lines=[
                {"product_id": values["product"], "quantity": "2", "unit_cost": "1"}
            ],
        ),
        owner,
        actor,
        db,
        uuid4(),
    )["id"]
    for action in ("submit", "approve"):
        purchases.transition_purchase(purchase, action, owner, actor, db, uuid4())
    line = purchases.purchase_detail(purchase, owner, db)["lines"][0]["id"]
    receipts.receive_purchase(
        purchase,
        receipts.ReceiptInput(lines=[{"line_id": line, "accepted_quantity": "2"}]),
        owner,
        actor,
        db,
        uuid4(),
    )  # Available recovers to 6.
    sale("3")
    assert low_stock_count(db, values) == 4
    assert reconcile_inventory(db, values["org"]) == []


def test_transfer_events_check_both_warehouses(low_stock_events):
    db, values = low_stock_events
    owner = Tenant(values["org"], Role.OWNER)
    actor = {"id": values["actor"]}
    destination = uuid4()
    db.execute(
        text(
            "INSERT INTO warehouses (id, organization_id, name, code) VALUES (:id, :org, 'Destination', 'DEST')"
        ),
        {**values, "id": destination},
    )
    reports.set_stock_threshold(
        destination,
        values["product"],
        reports.ThresholdInput(threshold="5"),
        owner,
        actor,
        db,
    )
    assert low_stock_count(db, values) == 1  # A missing balance counts as zero.

    def transfer(source, target, quantity):
        transfers.create_transfer(
            transfers.TransferInput(
                source_warehouse_id=source,
                destination_warehouse_id=target,
                product_id=values["product"],
                quantity=quantity,
            ),
            owner,
            actor,
            db,
            uuid4(),
        )

    transfer(values["warehouse"], destination, "2")
    assert low_stock_count(db, values) == 1
    transfer(values["warehouse"], destination, "5")
    assert low_stock_count(db, values) == 2  # Source shortage, destination recovery.
    transfer(destination, values["warehouse"], "6")
    assert low_stock_count(db, values) == 3
    transfer(values["warehouse"], destination, "5")
    assert low_stock_count(db, values) == 4
    assert reconcile_inventory(db, values["org"]) == []


def test_threshold_events_and_alerts_roll_back_atomically(low_stock_events):
    db, values = low_stock_events
    owner = Tenant(values["org"], Role.OWNER)
    actor = {"id": values["actor"]}
    for threshold, count in (
        ("12", 1),
        ("15", 1),
        ("8", 1),
        ("12", 2),
        ("12", 2),
        ("8", 2),
    ):
        reports.set_stock_threshold(
            values["warehouse"],
            values["product"],
            reports.ThresholdInput(threshold=threshold),
            owner,
            actor,
            db,
        )
        assert low_stock_count(db, values) == count
    jobs_before = db.scalar(text("SELECT count(*) FROM background_jobs"))
    with pytest.raises(RuntimeError, match="Rollback"), db.begin_nested():
        adjustments.create_adjustment(
            adjustments.AdjustmentInput(
                warehouse_id=values["warehouse"],
                product_id=values["product"],
                quantity_delta="-4",
                reason="Rolled back",
            ),
            owner,
            actor,
            db,
            uuid4(),
        )
        assert low_stock_count(db, values) == 3
        assert (
            db.scalar(text("SELECT count(*) FROM background_jobs")) == jobs_before + 1
        )
        raise RuntimeError("Rollback")
    assert low_stock_count(db, values) == 2
    assert db.scalar(text("SELECT count(*) FROM background_jobs")) == jobs_before
    assert (
        db.execute(
            text("SELECT alerted FROM stock_thresholds WHERE organization_id = :org"),
            values,
        ).scalar_one()
        is False
    )
    assert reconcile_inventory(db, values["org"]) == []


def test_stock_event_checks_only_affected_products(low_stock_events):
    db, values = low_stock_events
    other = uuid4()
    db.execute(
        text(
            "INSERT INTO products (id, organization_id, name, sku, unit_id, cost_price, selling_price) VALUES (:other, :org, 'Unrelated', 'OTHER', :unit, 0, 0)"
        ),
        {**values, "other": other},
    )
    db.execute(
        text(
            "INSERT INTO stock_thresholds (id, organization_id, warehouse_id, product_id, threshold) VALUES (:id, :org, :warehouse, :other, 5)"
        ),
        {**values, "id": uuid4(), "other": other},
    )
    adjustments.create_adjustment(
        adjustments.AdjustmentInput(
            warehouse_id=values["warehouse"],
            product_id=values["product"],
            quantity_delta="-6",
            reason="Count",
        ),
        Tenant(values["org"], Role.OWNER),
        {"id": values["actor"]},
        db,
        uuid4(),
    )
    assert low_stock_count(db, values) == 1
    assert (
        db.scalar(
            text(
                "SELECT alerted FROM stock_thresholds WHERE organization_id = :org AND product_id = :other"
            ),
            {**values, "other": other},
        )
        is False
    )


@pytest.mark.parametrize("order_kind", ["purchase", "sale"])
def test_organization_profile_locks_currency_on_first_draft(stock, order_kind) -> None:
    db, values = stock
    org = values["org"]
    owner = Tenant(org, Role.OWNER)
    actor = {"id": values["actor"]}
    response = Response()
    assert (
        organizations.organization_profile(org, owner, db, response).currency_locked
        is False
    )
    profile = organizations.OrganizationUpdate(
        name=" Updated Wholesale ",
        currency="EUR",
        address=" Market Street ",
        email="office@example.com",
        phone=" ",
    )
    organizations.update_organization(org, profile, owner, actor, db)
    organizations.update_organization(org, profile, owner, actor, db)
    saved = organizations.organization_profile(org, owner, db, response)
    assert saved.name == "Updated Wholesale"
    assert saved.currency == "EUR"
    assert saved.address == "Market Street"
    assert saved.email == "office@example.com"
    assert saved.phone is None
    row = audit_log.list_audit_log(
        owner, db, reports.report_dates(), response, action="organization.updated"
    )["items"]
    assert len(row) == 1
    details = audit_log.audit_detail(row[0]["id"], owner, db, response)
    assert details["actor_id"] == actor["id"]
    assert details["metadata"] == {"changed_fields": "name, currency, address, email"}
    with pytest.raises(HTTPException) as manager:
        organizations.update_organization(
            org, profile, Tenant(org, Role.MANAGER), actor, db
        )
    assert manager.value.status_code == 403
    with pytest.raises(HTTPException) as other_org:
        organizations.update_organization(uuid4(), profile, owner, actor, db)
    assert other_org.value.status_code == 404

    contact = uuid4()
    if order_kind == "purchase":
        db.execute(
            text(
                "INSERT INTO suppliers (id, organization_id, name) VALUES (:id, :org, 'Supplier')"
            ),
            {"id": contact, "org": org},
        )
        draft = purchases.PurchaseDraft(
            supplier_id=contact,
            warehouse_id=values["warehouse"],
            lines=[
                {"product_id": values["product"], "quantity": "1", "unit_cost": "5"}
            ],
        )
        order = purchases.create_purchase(draft, owner, actor, db, uuid4())
        table = "purchase_orders"
    else:
        db.execute(
            text(
                "INSERT INTO customers (id, organization_id, name) VALUES (:id, :org, 'Customer')"
            ),
            {"id": contact, "org": org},
        )
        draft = sales.SalesDraft(
            customer_id=contact,
            warehouse_id=values["warehouse"],
            lines=[
                {"product_id": values["product"], "quantity": "1", "unit_price": "5"}
            ],
        )
        order = sales.create_sale(draft, owner, actor, db, uuid4())
        table = "sales_orders"
    assert (
        db.execute(
            text(f"SELECT currency FROM {table} WHERE id = :id"), order
        ).scalar_one()
        == "EUR"
    )
    assert (
        organizations.organization_profile(org, owner, db, response).currency_locked
        is True
    )
    with pytest.raises(HTTPException) as locked:
        organizations.update_organization(
            org,
            profile.model_copy(update={"currency": "USD", "name": "Rejected"}),
            owner,
            actor,
            db,
        )
    assert locked.value.status_code == 409
    assert (
        organizations.organization_profile(org, owner, db, response).name == saved.name
    )
    organizations.update_organization(
        org, profile.model_copy(update={"email": None}), owner, actor, db
    )
    assert organizations.organization_profile(org, owner, db, response).email is None


def test_audit_log_filters_and_hides_private_metadata(stock) -> None:
    db, values = stock
    owner = Tenant(values["org"], Role.OWNER)
    entry_id = uuid4()
    db.execute(
        text("""
            INSERT INTO audit_logs (id, organization_id, actor_id, action, entity_type, entity_id, metadata, created_at)
            VALUES (:id, :org, :actor, 'sale.confirmed', 'sales_order', :product,
                '{"status":"confirmed","token":"test-only","other":{"nested":"test-only"}}', '2026-01-07T23:59:59Z')
        """),
        {**values, "id": entry_id},
    )
    response = Response()
    dates = reports.report_dates(date(2026, 1, 7), date(2026, 1, 7))
    result = audit_log.list_audit_log(
        owner,
        db,
        dates,
        response,
        actor="test",
        action="CONFIRMED",
        entity=str(values["product"]),
    )
    assert response.headers["Cache-Control"] == "no-store"
    assert [item["id"] for item in result["items"]] == [entry_id]
    assert "metadata" not in result["items"][0]
    assert audit_log.audit_detail(entry_id, owner, db, response)["metadata"] == {
        "status": "confirmed"
    }
    for filters in (
        {"actor": "missing"},
        {"action": "purchase"},
        {"entity": "invoice"},
        {"offset": 1},
    ):
        assert (
            audit_log.list_audit_log(owner, db, dates, response, **filters)["items"]
            == []
        )
    assert (
        audit_log.list_audit_log(
            owner, db, reports.report_dates(start=date(2026, 1, 8)), response
        )["items"]
        == []
    )
    other = Tenant(uuid4(), Role.OWNER)
    assert audit_log.list_audit_log(other, db, dates, response)["items"] == []
    with pytest.raises(HTTPException) as missing:
        audit_log.audit_detail(entry_id, other, db, response)
    assert missing.value.status_code == 404
    with pytest.raises(HTTPException) as denied:
        audit_log.list_audit_log(
            Tenant(values["org"], Role.MANAGER), db, dates, response
        )
    assert denied.value.status_code == 403
    with pytest.raises(DBAPIError, match="append-only"), db.begin_nested():
        db.execute(text("DELETE FROM audit_logs WHERE id = :id"), {"id": entry_id})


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

    monkeypatch.setattr(adjustment_service, "record_audit", fail_audit)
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


def test_purchase_transitions_record_actor_without_changing_stock(stock) -> None:
    db, values = stock
    supplier = uuid4()
    db.execute(
        text(
            "INSERT INTO suppliers (id, organization_id, name) VALUES (:supplier, :org, 'Test supplier')"
        ),
        {**values, "supplier": supplier},
    )
    manager = Tenant(values["org"], Role.MANAGER)
    actor = {"id": values["actor"]}
    draft = purchases.PurchaseDraft(
        supplier_id=supplier,
        warehouse_id=values["warehouse"],
        lines=[
            {"product_id": values["product"], "quantity": "2.25", "unit_cost": "1.525"}
        ],
    )
    order = purchases.create_purchase(draft, manager, actor, db, uuid4())["id"]
    with pytest.raises(HTTPException) as invalid, db.begin_nested():
        purchases.transition_purchase(order, "approve", manager, actor, db, uuid4())
    assert invalid.value.status_code == 409
    for action in ("submit", "approve"):
        key = uuid4()
        outcome = purchases.transition_purchase(order, action, manager, actor, db, key)
        assert (
            purchases.transition_purchase(order, action, manager, actor, db, key)
            == outcome
        )
    approved = purchases.purchase_detail(order, manager, db)
    assert approved["status"] == "approved"
    assert approved["total"] == "3.43125000"
    assert {entry["status"] for entry in approved["history"]} == {
        "draft",
        "pending_approval",
        "approved",
    }
    assert {entry["actor"] for entry in approved["history"]} == {"Tester"}
    warehouse_view = purchases.purchase_detail(
        order, Tenant(values["org"], Role.WAREHOUSE_STAFF), db
    )
    assert "supplier" not in warehouse_view and "total" not in warehouse_view
    assert "unit_cost" not in warehouse_view["lines"][0]
    assert (
        purchases.transition_purchase(order, "cancel", manager, actor, db, uuid4())[
            "status"
        ]
        == "cancelled"
    )
    assert (
        db.execute(
            text(
                "SELECT count(*) FROM inventory_movements WHERE organization_id = :org"
            ),
            values,
        ).scalar_one()
        == 0
    )


def test_sales_draft_and_reservation(stock) -> None:
    db, values = stock
    customer = uuid4()
    db.execute(
        text(
            "INSERT INTO customers (id, organization_id, name) VALUES (:customer, :org, 'Sales customer')"
        ),
        {**values, "customer": customer},
    )
    tenant = Tenant(values["org"], Role.SALES_STAFF)
    actor = {"id": values["actor"]}
    append(db, values, "receipt", "8", "0")
    draft = sales.SalesDraft(
        customer_id=customer,
        warehouse_id=values["warehouse"],
        lines=[
            {"product_id": values["product"], "quantity": "5.25", "unit_price": "1.25"}
        ],
    )
    first = sales.create_sale(draft, tenant, actor, db, uuid4())["id"]
    second = sales.create_sale(draft, tenant, actor, db, uuid4())["id"]
    balance = text(
        "SELECT on_hand_quantity, reserved_quantity, available_quantity FROM inventory_balances WHERE organization_id=:org"
    )
    assert db.execute(balance, values).one() == (8, 0, 8)
    key = uuid4()
    outcome = sales.confirm_sale(first, tenant, actor, db, key)
    assert sales.confirm_sale(first, tenant, actor, db, key) == outcome
    assert db.execute(balance, values).one() == (8, Decimal("5.25"), Decimal("2.75"))
    with pytest.raises(HTTPException) as conflict, db.begin_nested():
        sales.confirm_sale(second, tenant, actor, db, uuid4())
    assert conflict.value.status_code == 409
    assert sales.sale_detail(second, tenant, db)["status"] == "draft"
    warehouse_view = sales.sale_detail(
        first, Tenant(values["org"], Role.WAREHOUSE_STAFF), db
    )
    assert "customer" not in warehouse_view and "total" not in warehouse_view
    assert "unit_price" not in warehouse_view["lines"][0]
    assert warehouse_view["lines"][0]["reserved_quantity"] == "5.2500"
    assert reconcile_inventory(db, values["org"]) == []


def test_fulfillment_and_cancellation_reconcile_stock(stock) -> None:
    db, values = stock
    customer = uuid4()
    db.execute(
        text(
            "INSERT INTO customers (id, organization_id, name) VALUES (:customer, :org, 'Fulfillment customer')"
        ),
        {**values, "customer": customer},
    )
    seller = Tenant(values["org"], Role.SALES_STAFF)
    staff = Tenant(values["org"], Role.WAREHOUSE_STAFF)
    actor = {"id": values["actor"]}
    append(db, values, "receipt", "10", "0")
    balance = text(
        "SELECT on_hand_quantity, reserved_quantity, available_quantity FROM inventory_balances WHERE organization_id = :org"
    )

    def confirmed(quantity: str):
        draft = sales.SalesDraft(
            customer_id=customer,
            warehouse_id=values["warehouse"],
            confirm_now=True,
            lines=[
                {
                    "product_id": values["product"],
                    "quantity": quantity,
                    "unit_price": "1",
                }
            ],
        )
        order = sales.create_sale(draft, seller, actor, db, uuid4())["id"]
        return order, sales.sale_detail(order, staff, db)["lines"][0]["id"]

    order, line = confirmed("6")
    key = uuid4()
    batch = fulfillment.FulfillmentInput(
        lines=[{"line_id": line, "fulfilled_quantity": "2.25"}]
    )
    accepted = fulfillment.fulfill_sale(order, batch, staff, actor, db, key)
    assert fulfillment.fulfill_sale(order, batch, staff, actor, db, key) == accepted
    assert db.execute(balance, values).one() == (Decimal("7.75"), Decimal("3.75"), 4)
    with pytest.raises(HTTPException) as over, db.begin_nested():
        excessive = fulfillment.FulfillmentInput(
            lines=[{"line_id": line, "fulfilled_quantity": "4"}]
        )
        fulfillment.fulfill_sale(order, excessive, staff, actor, db, uuid4())
    assert over.value.status_code == 409
    cancel_key = uuid4()
    cancelled = fulfillment.cancel_sale(order, seller, actor, db, cancel_key)
    assert fulfillment.cancel_sale(order, seller, actor, db, cancel_key) == cancelled
    closed = sales.sale_detail(order, seller, db)
    assert closed["status"] == "cancelled"
    assert closed["lines"][0]["fulfilled_quantity"] == "2.2500"
    assert closed["fulfillments"][0]["id"] == accepted["id"]
    assert db.execute(balance, values).one() == (Decimal("7.75"), 0, Decimal("7.75"))
    assert db.execute(
        text(
            "SELECT reserved_delta FROM inventory_movements WHERE organization_id = :org AND movement_type = 'release'"
        ),
        values,
    ).scalar_one() == Decimal("-3.75")

    full, full_line = confirmed("2")
    complete = fulfillment.FulfillmentInput(
        lines=[{"line_id": full_line, "fulfilled_quantity": "2"}]
    )
    fulfillment.fulfill_sale(full, complete, staff, actor, db, uuid4())
    assert sales.sale_detail(full, staff, db)["status"] == "fulfilled"
    with pytest.raises(HTTPException) as cannot_cancel, db.begin_nested():
        fulfillment.cancel_sale(full, seller, actor, db, uuid4())
    assert cannot_cancel.value.status_code == 409
    assert db.execute(balance, values).one() == (Decimal("5.75"), 0, Decimal("5.75"))
    assert reconcile_inventory(db, values["org"]) == []


def test_issued_invoice_preserves_fulfilled_sale_and_pdf(stock) -> None:
    db, values = stock
    customer = uuid4()
    db.execute(
        text("""
            INSERT INTO customers (id, organization_id, name, address)
            VALUES (:customer, :org, 'Comptoir André', '18 Market Street')
        """),
        {**values, "customer": customer},
    )
    seller = Tenant(values["org"], Role.SALES_STAFF)
    staff = Tenant(values["org"], Role.WAREHOUSE_STAFF)
    actor = {"id": values["actor"]}
    append(db, values, "receipt", "10", "0")
    draft = sales.SalesDraft(
        customer_id=customer,
        warehouse_id=values["warehouse"],
        confirm_now=True,
        lines=[
            {"product_id": values["product"], "quantity": "4", "unit_price": "2.125"}
        ],
    )
    order = sales.create_sale(draft, seller, actor, db, uuid4())["id"]
    line = sales.sale_detail(order, seller, db)["lines"][0]["id"]
    data = invoices.InvoiceInput(sales_order_id=order)
    with pytest.raises(HTTPException, match="Close the sales order"), db.begin_nested():
        invoices.issue_invoice(data, seller, actor, db, uuid4())

    empty_order = sales.create_sale(
        draft.model_copy(update={"confirm_now": False}), seller, actor, db, uuid4()
    )["id"]
    fulfillment.cancel_sale(empty_order, seller, actor, db, uuid4())
    with pytest.raises(
        HTTPException, match="no fulfilled quantities"
    ), db.begin_nested():
        invoices.issue_invoice(
            invoices.InvoiceInput(sales_order_id=empty_order),
            seller,
            actor,
            db,
            uuid4(),
        )

    batch = fulfillment.FulfillmentInput(
        lines=[{"line_id": line, "fulfilled_quantity": "1.5"}]
    )
    fulfillment.fulfill_sale(order, batch, staff, actor, db, uuid4())
    fulfillment.cancel_sale(order, seller, actor, db, uuid4())
    with pytest.raises(HTTPException) as forbidden:
        invoices.issue_invoice(data, staff, actor, db, uuid4())
    assert forbidden.value.status_code == 403

    key = uuid4()
    issued = invoices.issue_invoice(data, seller, actor, db, key)
    invoice_id = issued["id"]
    assert invoices.issue_invoice(data, seller, actor, db, key) == issued
    with pytest.raises(
        HTTPException, match="already has an active invoice"
    ), db.begin_nested():
        invoices.issue_invoice(data, seller, actor, db, uuid4())
    assert sales.sale_detail(order, seller, db)["active_invoice_id"] == invoice_id
    assert "active_invoice_id" not in sales.sale_detail(order, staff, db)
    assert (
        db.execute(
            text("""
            SELECT actor_id FROM audit_logs WHERE entity_id = :invoice AND action = 'invoice.issued'
        """),
            {"invoice": invoice_id},
        ).scalar_one()
        == actor["id"]
    )

    db.execute(
        text(
            "UPDATE customers SET name = 'Renamed customer', address = '' WHERE id = :id"
        ),
        {"id": customer},
    )
    db.execute(
        text(
            "UPDATE organizations SET name = 'Renamed organization', currency = 'EUR' WHERE id = :org"
        ),
        values,
    )
    db.execute(
        text(
            "UPDATE products SET name = 'Renamed product', sku = 'NEW' WHERE id = :product"
        ),
        values,
    )
    history = invoices.list_invoices(seller, db, Response(), search="INV-000001")
    assert len(history["items"]) == 1
    assert history["items"][0]["customer"] == "Comptoir André"
    assert (
        invoices.list_invoices(Tenant(uuid4(), Role.OWNER), db, Response())["items"]
        == []
    )
    for tenant, status in ((staff, 403), (Tenant(uuid4(), Role.OWNER), 404)):
        with pytest.raises(HTTPException) as denied:
            invoices.download_invoice(invoice_id, tenant, db)
        assert denied.value.status_code == status

    detail = invoices.invoice_detail(invoice_id, seller, db, Response())
    assert detail["currency"] == "USD"
    assert detail["total"] == "3.18750000"
    assert detail["snapshot"]["lines"] == [
        {
            "id": str(line),
            "product": "Test product",
            "sku": "TEST",
            "quantity": "1.5000",
            "unit_price": "2.1250",
            "line_total": "3.18750000",
        }
    ]
    pdf = invoices.download_invoice(invoice_id, seller, db)
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.headers["content-disposition"] == 'attachment; filename="INV-000001.pdf"'
    assert pdf.headers["cache-control"] == "no-store"
    page = PdfReader(BytesIO(pdf.body)).pages[0].extract_text()
    for issued_text in (
        "INV-000001",
        "Comptoir André",
        "18 Market Street",
        "Inventory fixture",
        "Test product",
        "TEST",
        "1.5",
        "USD 2.125",
        "USD 3.1875",
    ):
        assert issued_text in page
    assert "Renamed" not in page
    assert reconcile_inventory(db, values["org"]) == []


def test_manual_payments_and_invoice_replacement(stock) -> None:
    db, values = stock
    customer = uuid4()
    db.execute(
        text(
            "INSERT INTO customers (id, organization_id, name) VALUES (:customer, :org, 'Payment customer')"
        ),
        {**values, "customer": customer},
    )
    actor = {"id": values["actor"]}
    seller = Tenant(values["org"], Role.SALES_STAFF)
    manager = Tenant(values["org"], Role.MANAGER)
    staff = Tenant(values["org"], Role.WAREHOUSE_STAFF)
    append(db, values, "receipt", "2", "0")

    def issue():
        draft = sales.SalesDraft(
            customer_id=customer,
            warehouse_id=values["warehouse"],
            confirm_now=True,
            lines=[
                {"product_id": values["product"], "quantity": "1", "unit_price": "10"}
            ],
        )
        order = sales.create_sale(draft, seller, actor, db, uuid4())["id"]
        line = sales.sale_detail(order, seller, db)["lines"][0]["id"]
        batch = fulfillment.FulfillmentInput(
            lines=[{"line_id": line, "fulfilled_quantity": "1"}]
        )
        fulfillment.fulfill_sale(order, batch, staff, actor, db, uuid4())
        data = invoices.InvoiceInput(sales_order_id=order)
        return data, invoices.issue_invoice(data, seller, actor, db, uuid4())["id"]

    def payment(amount: str):
        return invoices.PaymentInput(
            amount=amount,
            payment_date="2026-11-29",
            method="Bank transfer",
            reference="REF-01",
            notes="Received manually",
        )

    _, payable = issue()
    with pytest.raises(ValidationError):
        payment("0")
    with pytest.raises(ValidationError):
        payment("0.000000001")
    with pytest.raises(HTTPException) as forbidden:
        invoices.record_payment(payable, payment("4"), staff, actor, db, uuid4())
    assert forbidden.value.status_code == 403
    other_org = uuid4()
    db.execute(
        text(
            "INSERT INTO organizations (id, name, currency) VALUES (:org, 'Other tenant', 'USD')"
        ),
        {"org": other_org},
    )
    with pytest.raises(HTTPException) as other_tenant, db.begin_nested():
        invoices.record_payment(
            payable, payment("4"), Tenant(other_org, Role.OWNER), actor, db, uuid4()
        )
    assert other_tenant.value.status_code == 404

    key = uuid4()
    first = invoices.record_payment(payable, payment("4"), seller, actor, db, key)
    assert (
        invoices.record_payment(payable, payment("4.00"), seller, actor, db, key)
        == first
    )
    with pytest.raises(HTTPException, match="different details"), db.begin_nested():
        invoices.record_payment(payable, payment("5"), seller, actor, db, key)
    partial = invoices.invoice_detail(payable, seller, db, Response())
    assert (
        partial["payment_status"],
        partial["paid_amount"],
        partial["outstanding_amount"],
    ) == ("partially_paid", "4.00000000", "6.00000000")
    assert partial["payments"] == [
        {
            "id": str(first["id"]),
            "amount": "4.00000000",
            "payment_date": "2026-11-29",
            "method": "Bank transfer",
            "reference": "REF-01",
            "notes": "Received manually",
            "recorded_by": "Tester",
        }
    ]
    with pytest.raises(
        HTTPException, match="exceeds the outstanding balance"
    ), db.begin_nested():
        invoices.record_payment(
            payable, payment("6.00000001"), seller, actor, db, uuid4()
        )
    with pytest.raises(
        HTTPException, match="Only active unpaid invoices"
    ), db.begin_nested():
        invoices.void_invoice(payable, manager, actor, db, uuid4())
    invoices.record_payment(payable, payment("6"), seller, actor, db, uuid4())
    paid = invoices.invoice_detail(payable, seller, db, Response())
    assert paid["payment_status"] == "paid"
    assert paid["outstanding_amount"] == "0.00000000"
    assert len(paid["payments"]) == 2

    order, unpaid = issue()
    original = invoices.invoice_detail(unpaid, seller, db, Response())
    with pytest.raises(HTTPException) as cannot_void:
        invoices.void_invoice(unpaid, seller, actor, db, uuid4())
    assert cannot_void.value.status_code == 403
    void_key = uuid4()
    assert invoices.void_invoice(unpaid, manager, actor, db, void_key) == {"id": unpaid}
    assert invoices.void_invoice(unpaid, manager, actor, db, void_key) == {"id": unpaid}
    with pytest.raises(
        HTTPException, match="Voided invoices cannot receive payments"
    ), db.begin_nested():
        invoices.record_payment(unpaid, payment("1"), seller, actor, db, uuid4())
    assert "active_invoice_id" not in sales.sale_detail(
        order.sales_order_id, seller, db
    )
    replacement = invoices.issue_invoice(order, seller, actor, db, uuid4())["id"]
    old = invoices.invoice_detail(unpaid, seller, db, Response())
    assert old["voided_at"] is not None
    assert old["snapshot"] == original["snapshot"]
    assert old["outstanding_amount"] == "0"
    assert old["replacement_invoice_id"] == replacement
    pdf = invoices.download_invoice(unpaid, seller, db)
    assert "Voided" in PdfReader(BytesIO(pdf.body)).pages[0].extract_text()
    history = invoices.list_invoices(seller, db, Response())["items"]
    assert [item["invoice_number"] for item in history] == [3, 2, 1]
    assert [item["id"] for item in history] == [replacement, unpaid, payable]
    assert history[1]["voided_at"] == old["voided_at"]
    assert (
        db.execute(
            text("""
            SELECT action, count(*) FROM audit_logs
            WHERE organization_id = :org AND action IN ('invoice.payment_recorded', 'invoice.voided')
            GROUP BY action ORDER BY action
        """),
            values,
        ).all()
        == [("invoice.payment_recorded", 2), ("invoice.voided", 1)]
    )


def test_purchase_receipts_update_only_accepted_stock(stock) -> None:
    db, values = stock
    supplier = uuid4()
    db.execute(
        text(
            "INSERT INTO suppliers (id, organization_id, name) VALUES (:supplier, :org, 'Receipt supplier')"
        ),
        {**values, "supplier": supplier},
    )
    manager = Tenant(values["org"], Role.MANAGER)
    staff = Tenant(values["org"], Role.WAREHOUSE_STAFF)
    actor = {"id": values["actor"]}
    draft = purchases.PurchaseDraft(
        supplier_id=supplier,
        warehouse_id=values["warehouse"],
        lines=[{"product_id": values["product"], "quantity": "5.75", "unit_cost": "1"}],
    )
    order = purchases.create_purchase(draft, manager, actor, db, uuid4())["id"]
    line = purchases.purchase_detail(order, staff, db)["lines"][0]["id"]

    def batch(amount: str) -> receipts.ReceiptInput:
        return receipts.ReceiptInput(
            lines=[{"line_id": line, "accepted_quantity": amount}]
        )

    with pytest.raises(HTTPException) as unapproved, db.begin_nested():
        receipts.receive_purchase(order, batch("2"), staff, actor, db, uuid4())
    assert unapproved.value.status_code == 409
    for action in ("submit", "approve"):
        purchases.transition_purchase(order, action, manager, actor, db, uuid4())
    key = uuid4()
    first = receipts.receive_purchase(order, batch("2.25"), staff, actor, db, key)
    assert (
        receipts.receive_purchase(order, batch("2.2500"), staff, actor, db, key)
        == first
    )
    partial = purchases.purchase_detail(order, staff, db)
    assert partial["status"] == "partially_received"
    assert partial["lines"][0]["remaining_quantity"] == "3.5000"
    assert partial["receipts"][0]["lines"][0]["accepted_quantity"] == "2.2500"
    with pytest.raises(HTTPException) as over, db.begin_nested():
        receipts.receive_purchase(order, batch("3.5001"), staff, actor, db, uuid4())
    assert over.value.status_code == 409
    receipts.receive_purchase(order, batch("3.5"), staff, actor, db, uuid4())
    with pytest.raises(HTTPException) as closed, db.begin_nested():
        receipts.receive_purchase(order, batch("1"), staff, actor, db, uuid4())
    assert closed.value.status_code == 409
    final = purchases.purchase_detail(order, staff, db)
    assert final["status"] == "received"
    assert len(final["receipts"]) == 2
    assert all(receipt["actor"] == "Tester" for receipt in final["receipts"])
    assert db.execute(
        text(
            "SELECT on_hand_quantity FROM inventory_balances WHERE organization_id = :org"
        ),
        values,
    ).scalar_one() == Decimal("5.75")
    assert (
        db.execute(
            text(
                "SELECT count(*) FROM inventory_movements WHERE organization_id = :org AND movement_type = 'receipt'"
            ),
            values,
        ).scalar_one()
        == 2
    )
    assert reconcile_inventory(db, values["org"]) == []
