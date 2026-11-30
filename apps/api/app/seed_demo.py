"""Create an explicitly labeled sample tenant through the public API."""

import json
import os
from datetime import date
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPCookieProcessor, Request, build_opener
from uuid import uuid4

ORGANIZATION = "[DEMO] TradeFlow Supply"
COMPLETE = "[DEMO] Seed v1 complete"


class DemoAPI:
    def __init__(self) -> None:
        self.origin = os.getenv("WEB_ORIGIN", "http://localhost:3000")
        default_base = (
            self.origin
            if os.getenv("SESSION_COOKIE_SECURE", "false") != "false"
            else "http://127.0.0.1:8000"
        )
        self.base = os.getenv("DEMO_BASE_URL", default_base).rstrip("/")
        self.client = build_opener(HTTPCookieProcessor(CookieJar()))

    def request(self, method: str, path: str, body: dict | None = None):
        request = Request(
            self.base + "/api/v1" + path,
            data=json.dumps(body).encode() if body is not None else None,
            method=method,
            headers={
                "Content-Type": "application/json",
                "Origin": self.origin,
                "Idempotency-Key": str(uuid4()),
            },
        )
        with self.client.open(request, timeout=30) as response:
            payload = response.read()
            return json.loads(payload) if payload else None

    def items(self, path: str) -> list[dict]:
        rows, offset = [], 0
        while True:
            payload = self.request("GET", path + "?" + urlencode({"offset": offset}))
            rows.extend(payload["items"])
            if not payload["has_more"]:
                return rows
            offset += 25


def seed(api: DemoAPI, email: str, password: str) -> dict:
    credentials = {"email": email, "password": password}
    try:
        api.request("POST", "/auth/login", credentials)
    except HTTPError as exc:
        if exc.code != 401:
            raise
        api.request("POST", "/auth/register", {**credentials, "name": "Demo Owner"})
    choices = api.request("GET", "/organizations/choices")
    if choices:
        demo = next((item for item in choices if item["name"] == ORGANIZATION), None)
        if demo is None or demo["role"] != "owner":
            raise ValueError(
                "Use a dedicated demo account without other organizations."
            )
        api.request("POST", "/organizations/switch", {"organization_id": demo["id"]})
        if any(row["name"] == COMPLETE for row in api.items("/catalog/categories")):
            return {"organization": ORGANIZATION, "status": "already seeded"}
        raise ValueError(
            "An incomplete demo tenant exists. Inspect it before using a fresh demo account; "
            "existing business data will not be overwritten."
        )
    api.request("POST", "/organizations", {"name": ORGANIZATION, "currency": "USD"})
    unit = api.request("POST", "/catalog/units", {"name": "Each"})
    category = api.request("POST", "/catalog/categories", {"name": "Demo supplies"})
    warehouse = api.request(
        "POST", "/warehouses", {"name": "Demo Central", "code": "DEMO-C"}
    )
    api.request("POST", "/warehouses", {"name": "Demo East", "code": "DEMO-E"})
    suppliers, customers = [], []
    for index in range(1, 11):
        suppliers.append(
            api.request("POST", "/suppliers", {"name": f"Demo Supplier {index:02}"})
        )
        customers.append(
            api.request("POST", "/customers", {"name": f"Demo Customer {index:02}"})
        )
    products = []
    for index in range(1, 101):
        product = api.request(
            "POST",
            "/products",
            {
                "name": f"Demo Supply {index:03}",
                "sku": f"DEMO-{index:03}",
                "unit_id": unit["id"],
                "category_id": category["id"],
                "description": "Fictional sample data for the TradeFlow demonstration.",
                "cost_price": "5",
                "selling_price": "10",
            },
        )
        products.append(product)
        api.request(
            "POST",
            "/inventory/adjustments",
            {
                "warehouse_id": warehouse["id"],
                "product_id": product["id"],
                "quantity_delta": "20",
                "reason": "Demo opening inventory (fictional sample data)",
            },
        )
    for index in range(10):
        line = {"product_id": products[index]["id"], "quantity": "10", "unit_cost": "5"}
        purchase = api.request(
            "POST",
            "/purchase-orders",
            {
                "supplier_id": suppliers[index]["id"],
                "warehouse_id": warehouse["id"],
                "lines": [line],
            },
        )
        path = "/purchase-orders/" + purchase["id"]
        for action in ("submit", "approve"):
            api.request("POST", path + "/actions/" + action)
        detail = api.request("GET", path)
        for quantity in ("6", "4"):
            api.request(
                "POST",
                path + "/receipts",
                {
                    "lines": [
                        {
                            "line_id": detail["lines"][0]["id"],
                            "accepted_quantity": quantity,
                        }
                    ]
                },
            )
        sale = api.request(
            "POST",
            "/sales-orders",
            {
                "customer_id": customers[index]["id"],
                "warehouse_id": warehouse["id"],
                "confirm_now": True,
                "lines": [
                    {
                        "product_id": products[index]["id"],
                        "quantity": "4",
                        "unit_price": "10",
                    }
                ],
            },
        )
        sale_path = "/sales-orders/" + sale["id"]
        detail = api.request("GET", sale_path)
        api.request(
            "POST",
            sale_path + "/fulfillments",
            {
                "lines": [
                    {
                        "line_id": detail["lines"][0]["id"],
                        "fulfilled_quantity": "2",
                    }
                ]
            },
        )
        api.request("POST", sale_path + "/actions/cancel")
        invoice = api.request("POST", "/invoices", {"sales_order_id": sale["id"]})
        if index < 5:
            api.request(
                "POST",
                "/invoices/" + invoice["id"] + "/payments",
                {
                    "amount": "20",
                    "payment_date": date.today().isoformat(),
                    "method": "Demo bank transfer",
                    "reference": f"DEMO-PAY-{index + 1:02}",
                },
            )
        api.request(
            "POST",
            "/sales-orders",
            {
                "customer_id": customers[index]["id"],
                "warehouse_id": warehouse["id"],
                "confirm_now": True,
                "lines": [
                    {
                        "product_id": products[index]["id"],
                        "quantity": "3",
                        "unit_price": "10",
                    }
                ],
            },
        )
    for product in products[:2]:
        api.request(
            "PUT",
            f"/warehouses/{warehouse['id']}/stock-thresholds/{product['id']}",
            {"threshold": "30"},
        )
    api.request("POST", "/catalog/categories", {"name": COMPLETE})
    return {
        "organization": ORGANIZATION,
        "status": "seeded",
        "products": 100,
        "warehouses": 2,
        "suppliers": 10,
        "customers": 10,
        "purchases": 10,
        "sales": 20,
        "invoices": 10,
    }


def main() -> None:
    email, password = os.getenv("DEMO_EMAIL"), os.getenv("DEMO_PASSWORD")
    if not email or not password:
        raise SystemExit("Set DEMO_EMAIL and DEMO_PASSWORD (at least 12 characters).")
    if not 12 <= len(password) <= 128:
        raise SystemExit("DEMO_PASSWORD must contain 12 to 128 characters.")
    try:
        print(json.dumps(seed(DemoAPI(), email, password)))
    except HTTPError as exc:
        raise SystemExit(
            f"Demo API request {urlsplit(exc.url).path} failed with HTTP {exc.code}: {exc.read().decode()}"
        ) from None
    except ValueError as exc:
        raise SystemExit(str(exc)) from None


if __name__ == "__main__":
    main()
