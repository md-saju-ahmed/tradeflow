import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

async function registerOrganization(page: Page) {
  const suffix = randomUUID().slice(0, 8);
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Workflow Tester");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`workflow-${suffix}@example.com`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("Workflow-password-123");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("Workflow-password-123");
  const registration = page.waitForResponse("**/api/v1/auth/register");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  const response = await registration;
  expect(response.status(), await response.text()).toBe(201);
  await expect(page).toHaveURL(/\/onboarding$/);
  await page
    .getByLabel("Organization name", { exact: true })
    .fill(`E2E Supply ${suffix}`);
  await page.getByLabel("Currency code (for example, USD)").fill("USD");
  await page
    .getByRole("button", { name: "Create organization", exact: true })
    .click();
  await page.waitForURL("**/dashboard");
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
}

async function api(
  page: Page,
  method: string,
  path: string,
  data?: Record<string, unknown>,
) {
  const response = await page.request.fetch("/api/v1" + path, {
    method,
    headers: {
      Origin: new URL(page.url()).origin,
      "Idempotency-Key": randomUUID(),
    },
    data,
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(
    true,
  );
  return response.status() === 204 ? null : response.json();
}

async function choose(page: Page, label: string, option: string | RegExp) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option }).click();
}

test("real purchase-to-invoice workflow preserves stock and payment totals", async ({
  page,
}) => {
  await registerOrganization(page);
  const unit = await api(page, "POST", "/catalog/units", { name: "Each" });
  const warehouse = await api(page, "POST", "/warehouses", {
    name: "E2E Warehouse",
    code: "MAIN",
  });
  const supplier = await api(page, "POST", "/suppliers", {
    name: "E2E Supplier",
  });
  const customer = await api(page, "POST", "/customers", {
    name: "E2E Customer",
  });
  const product = await api(page, "POST", "/products", {
    name: "E2E Product",
    sku: "E2E-01",
    unit_id: unit.id,
    cost_price: "5",
    selling_price: "10",
  });

  await page.goto("/purchase-orders/new");
  await choose(page, "Supplier", "E2E Supplier");
  await choose(page, "Receiving warehouse", /E2E Warehouse/);
  await choose(page, "Product", /E2E Product/);
  await page.getByLabel("Quantity", { exact: true }).fill("10");
  await page.getByLabel("Unit cost", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.waitForURL(/\/purchase-orders\/[a-f0-9-]+$/);
  const purchaseId = page.url().split("/").at(-1);
  await page
    .getByRole("button", { name: "Submit for approval", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Approve order", exact: true })
    .click();
  await page.getByRole("link", { name: "Receive goods", exact: true }).click();
  await page.getByLabel(/Accepted quantity for E2E Product/).fill("10");
  await page
    .getByRole("button", { name: "Review receipt", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm receipt", exact: true })
    .click();
  await page.waitForURL("**/purchase-orders/" + purchaseId);
  expect(
    (await api(page, "GET", "/purchase-orders/" + purchaseId)).status,
  ).toBe("received");

  await page.goto("/sales-orders/new");
  await choose(page, "Customer", "E2E Customer");
  await choose(page, "Fulfillment warehouse", /E2E Warehouse/);
  await choose(page, "Product", /E2E Product/);
  await page.getByLabel("Quantity", { exact: true }).fill("4");
  await page.getByLabel("Unit price", { exact: true }).fill("10");
  await page
    .getByRole("button", { name: "Confirm order", exact: true })
    .click();
  await page.waitForURL(/\/sales-orders\/[a-f0-9-]+$/);
  const saleId = page.url().split("/").at(-1);
  await page.getByRole("link", { name: "Fulfill order", exact: true }).click();
  await page.getByLabel(/Fulfilled quantity for E2E Product/).fill("4");
  await page
    .getByRole("button", { name: "Review fulfillment", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm fulfillment", exact: true })
    .click();
  await page.waitForURL("**/sales-orders/" + saleId);
  await page
    .getByRole("button", { name: "Issue invoice", exact: true })
    .click();
  await page.waitForURL(/\/invoices\/[a-f0-9-]+$/);
  const invoiceId = page.url().split("/").at(-1);
  await page.getByLabel("Amount (USD)", { exact: true }).fill("40");
  await page
    .getByLabel("Payment date", { exact: true })
    .fill(new Date().toISOString().slice(0, 10));
  await page.getByLabel("Method", { exact: true }).fill("Bank transfer");
  await page.getByLabel("Reference", { exact: true }).fill("E2E payment");
  await page
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (await api(page, "GET", "/invoices/" + invoiceId)).payment_status,
    )
    .toBe("paid");
  const invoice = await api(page, "GET", "/invoices/" + invoiceId);
  expect(Number(invoice.paid_amount)).toBe(40);
  expect(Number(invoice.outstanding_amount)).toBe(0);
  const pdf = await page.request.get(`/api/v1/invoices/${invoiceId}/pdf`);
  expect(pdf.ok()).toBe(true);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  const balances = await api(
    page,
    "GET",
    `/inventory/balances?warehouse_id=${warehouse.id}&product_id=${product.id}`,
  );
  expect(balances.items).toHaveLength(1);
  expect(Number(balances.items[0].on_hand_quantity)).toBe(6);
  expect(Number(balances.items[0].reserved_quantity)).toBe(0);
  expect(Number(balances.items[0].available_quantity)).toBe(6);
  expect(
    (await api(page, "GET", "/purchase-orders/" + purchaseId)).supplier,
  ).toBe("E2E Supplier");
  expect((await api(page, "GET", "/sales-orders/" + saleId)).customer).toBe(
    "E2E Customer",
  );
  expect(supplier.id).toBeTruthy();
  expect(customer.id).toBeTruthy();
});

test("a second organization cannot read or update the first organization's warehouse", async ({
  page,
  browser,
  baseURL,
}) => {
  await registerOrganization(page);
  const warehouse = await api(page, "POST", "/warehouses", {
    name: "Private warehouse",
    code: "PRIVATE",
  });
  const other = await browser.newContext({ baseURL });
  try {
    const outsider = await other.newPage();
    await registerOrganization(outsider);
    for (const method of ["GET", "PUT"]) {
      const response = await outsider.request.fetch(
        `/api/v1/warehouses/${warehouse.id}`,
        {
          method,
          headers: { Origin: new URL(outsider.url()).origin },
          ...(method === "PUT"
            ? { data: { name: "Unauthorized change", code: "CHANGED" } }
            : {}),
        },
      );
      expect(response.status()).toBe(404);
    }
    await outsider.goto(`/warehouses/${warehouse.id}`);
    await expect(
      outsider.getByRole("heading", {
        name: "This page is off the shelf.",
        exact: true,
      }),
    ).toBeVisible();
  } finally {
    await other.close();
  }
});
