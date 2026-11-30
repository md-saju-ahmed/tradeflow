import { test, expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";

const password = "Release-check-password-123";
const mailpit = process.env.E2E_MAILPIT_URL ?? "http://localhost:8025";

async function account(
  client: APIRequestContext,
  origin: string,
  email: string,
  onboard = true,
) {
  const registered = await client.post("/api/v1/auth/register", {
    headers: { Origin: origin },
    data: { name: "Release Tester", email, password },
  });
  expect(registered.status(), await registered.text()).toBe(201);
  if (onboard) {
    const organization = await client.post("/api/v1/organizations", {
      headers: { Origin: origin },
      data: {
        name: "Release sample " + randomUUID().slice(0, 8),
        currency: "USD",
      },
    });
    expect(organization.status(), await organization.text()).toBe(201);
  }
}

async function mailLink(
  client: APIRequestContext,
  email: string,
  route: "invite" | "reset-password",
) {
  let token = "";
  await expect
    .poll(
      async () => {
        const search = await client.get(
          `${mailpit}/api/v1/search?query=${encodeURIComponent("to:" + email)}`,
        );
        expect(search.ok()).toBe(true);
        const { messages } = await search.json();
        for (const message of messages ?? []) {
          const detail = await client.get(
            `${mailpit}/api/v1/message/${message.ID}`,
          );
          const content = await detail.json();
          const match = (content.Text ?? "").match(
            new RegExp(`/${route}/([A-Za-z0-9_-]{43})`),
          );
          if (match) {
            token = match[1];
            return true;
          }
        }
        return false;
      },
      {
        timeout: 30_000,
        message: "The background worker delivers the action email to Mailpit",
      },
    )
    .toBe(true);
  return token;
}

test("sessions, origin protection, and safe errors enforce browser security boundaries", async ({
  playwright,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const client = await playwright.request.newContext({ baseURL });
  const anonymous = await playwright.request.newContext({ baseURL });
  try {
    const email = `release-${randomUUID()}@example.com`;
    await account(client, origin, email);
    const cookie = (await client.storageState()).cookies.find(
      (item) => item.name === "tradeflow_session",
    )!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("Lax");
    expect(cookie.secure).toBe(origin.startsWith("https:"));
    expect(cookie.expires).toBeGreaterThan(Date.now() / 1000);
    for (const path of [
      "/auth/me",
      "/products",
      "/inventory/balances",
      "/invoices",
      "/audit-logs",
    ]) {
      expect((await anonymous.get("/api/v1" + path)).status()).toBe(401);
    }
    const rejectedOrigins: Record<string, string>[] = [
      { Origin: "https://untrusted.example" },
      {},
    ];
    for (const headers of rejectedOrigins) {
      const denied = await client.post("/api/v1/warehouses", {
        headers,
        data: { name: "Rejected", code: "NO" },
      });
      expect(denied.status()).toBe(403);
    }
    const invalid = await client.post("/api/v1/auth/login", {
      headers: { Origin: origin, "Content-Type": "application/json" },
      data: '{"password":"private-test-value"',
    });
    expect(invalid.status()).toBe(422);
    expect(await invalid.text()).not.toContain("private-test-value");
    expect(invalid.headers()["x-request-id"]).toBeTruthy();
    const landing = await client.get("/");
    expect(landing.headers()["x-content-type-options"]).toBe("nosniff");
    expect(landing.headers()["x-frame-options"]).toBe("DENY");
    const sensitive = await anonymous.get("/login");
    expect(sensitive.headers()["referrer-policy"]).toBe("no-referrer");
    expect(
      (
        await client.post("/api/v1/auth/logout", {
          headers: { Origin: origin },
        })
      ).status(),
    ).toBe(204);
    expect((await client.get("/api/v1/auth/me")).status()).toBe(401);
    for (let attempt = 0; attempt < 11; attempt++) {
      const denied = await client.post("/api/v1/auth/login", {
        headers: { Origin: origin },
        data: { email, password: "Incorrect-test-password" },
      });
      expect(denied.status()).toBe(attempt === 10 ? 429 : 401);
    }
  } finally {
    await client.dispose();
    await anonymous.dispose();
  }
});

test("foreign catalog, orders, invoices, notifications, audit records and exports remain tenant scoped", async ({
  playwright,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const owner = await playwright.request.newContext({ baseURL });
  const outsider = await playwright.request.newContext({ baseURL });
  const headers = { Origin: origin };
  const post = async (
    path: string,
    data: Record<string, unknown>,
    status = 201,
    key = randomUUID(),
  ) => {
    const response = await owner.post("/api/v1" + path, {
      headers: { ...headers, "Idempotency-Key": key },
      data,
    });
    expect(response.status(), await response.text()).toBe(status);
    return response.json();
  };
  try {
    await account(owner, origin, `scope-owner-${randomUUID()}@example.com`);
    await account(
      outsider,
      origin,
      `scope-outsider-${randomUUID()}@example.com`,
    );
    const unit = await post("/catalog/units", { name: "Each" });
    const warehouse = await post("/warehouses", {
      name: "Private warehouse",
      code: "PRIVATE",
    });
    const supplier = await post("/suppliers", { name: "Private supplier" });
    const customer = await post("/customers", { name: "Private customer" });
    const productData = {
      name: "Private product",
      sku: "PRIVATE",
      unit_id: unit.id,
      cost_price: "5",
      selling_price: "10",
    };
    const product = await post("/products", productData);
    const adjustment = {
      warehouse_id: warehouse.id,
      product_id: product.id,
      quantity_delta: "2",
      reason: "Release fixture",
    };
    const key = randomUUID();
    expect(
      (await post("/inventory/adjustments", adjustment, 201, key)).id,
    ).toBe((await post("/inventory/adjustments", adjustment, 201, key)).id);
    const purchase = await post("/purchase-orders", {
      supplier_id: supplier.id,
      warehouse_id: warehouse.id,
      lines: [{ product_id: product.id, quantity: "1", unit_cost: "5" }],
    });
    const sale = await post("/sales-orders", {
      customer_id: customer.id,
      warehouse_id: warehouse.id,
      confirm_now: true,
      lines: [{ product_id: product.id, quantity: "1", unit_price: "10" }],
    });
    const detail = await (
      await owner.get(`/api/v1/sales-orders/${sale.id}`)
    ).json();
    await post(`/sales-orders/${sale.id}/fulfillments`, {
      lines: [{ line_id: detail.lines[0].id, fulfilled_quantity: "1" }],
    });
    const invoice = await post("/invoices", { sales_order_id: sale.id });
    const report = await post(
      "/report-exports",
      { kind: "inventory-valuation" },
      202,
    );
    await expect
      .poll(
        async () => {
          const response = await owner.get(
            `/api/v1/report-exports/${report.id}`,
          );
          return (await response.json()).status;
        },
        { timeout: 30_000 },
      )
      .toBe("ready");
    const download = await owner.get(
      `/api/v1/report-exports/${report.id}/download`,
    );
    expect(download.status()).toBe(200);
    expect(download.headers()["content-type"]).toContain("text/csv");
    const audit = (await (await owner.get("/api/v1/audit-logs")).json())
      .items[0];
    const notification = (
      await (await owner.get("/api/v1/notifications")).json()
    ).items[0];
    for (const path of [
      `/products/${product.id}`,
      `/warehouses/${warehouse.id}`,
      `/suppliers/${supplier.id}`,
      `/customers/${customer.id}`,
      `/purchase-orders/${purchase.id}`,
      `/sales-orders/${sale.id}`,
      `/invoices/${invoice.id}`,
      `/invoices/${invoice.id}/pdf`,
      `/audit-logs/${audit.id}`,
      `/report-exports/${report.id}`,
      `/report-exports/${report.id}/download`,
    ]) {
      expect((await outsider.get("/api/v1" + path)).status(), path).toBe(404);
    }
    expect(
      (
        await outsider.put(`/api/v1/products/${product.id}`, {
          headers,
          data: productData,
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await outsider.put(`/api/v1/notifications/${notification.id}/read`, {
          headers,
        })
      ).status(),
    ).toBe(404);
    for (const path of [
      "/products",
      "/customers",
      "/suppliers",
      "/warehouses",
      "/sales-orders",
      "/purchase-orders",
      "/invoices",
      "/inventory/balances",
      "/inventory/movements",
      "/notifications",
    ]) {
      const response = await outsider.get("/api/v1" + path);
      expect(response.status(), path).toBe(200);
      expect((await response.json()).items, path).toEqual([]);
    }
    const balance = await (
      await owner.get(`/api/v1/inventory/balances?product_id=${product.id}`)
    ).json();
    expect(Number(balance.items[0].on_hand_quantity)).toBe(1);
    expect(Number(balance.items[0].reserved_quantity)).toBe(0);
  } finally {
    await owner.dispose();
    await outsider.dispose();
  }
});

test("stock changes create one immediate alert per shortage", async ({
  playwright,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const owner = await playwright.request.newContext({ baseURL });
  const headers = { Origin: origin };
  try {
    await account(owner, origin, `stock-events-${randomUUID()}@example.com`);
    const post = async (
      path: string,
      data: Record<string, unknown>,
      key = randomUUID(),
    ) => {
      const response = await owner.post("/api/v1" + path, {
        headers: { ...headers, "Idempotency-Key": key },
        data,
      });
      expect(response.status(), await response.text()).toBe(201);
      return response.json();
    };
    const unit = await post("/catalog/units", { name: "Each" });
    const warehouse = await post("/warehouses", {
      name: "Stock events",
      code: "EVENTS",
    });
    const product = await post("/products", {
      name: "Event product",
      sku: "EVENT",
      unit_id: unit.id,
      cost_price: "1",
      selling_price: "2",
    });
    const adjust = (quantity_delta: string, key = randomUUID()) =>
      post(
        "/inventory/adjustments",
        {
          warehouse_id: warehouse.id,
          product_id: product.id,
          quantity_delta,
          reason: "Event check",
        },
        key,
      );
    const alerts = async () => {
      const response = await owner.get("/api/v1/notifications?kind=low_stock");
      expect(response.status()).toBe(200);
      return (await response.json()).items;
    };
    await adjust("10");
    const threshold = await owner.put(
      `/api/v1/warehouses/${warehouse.id}/stock-thresholds/${product.id}`,
      {
        headers,
        data: { threshold: "5" },
      },
    );
    expect(threshold.status()).toBe(204);
    expect(await alerts()).toHaveLength(0);
    const key = randomUUID();
    await adjust("-6", key);
    expect(await alerts()).toHaveLength(1);
    await adjust("-6", key);
    expect(await alerts()).toHaveLength(1);
    await adjust("6");
    await adjust("-6");
    expect(await alerts()).toHaveLength(2);
    // Email is off by default. In-app alerts still arrive.
    const preferences = await owner.get(
      "/api/v1/auth/notification-preferences",
    );
    expect((await preferences.json()).low_stock_email).toBe(false);
  } finally {
    await owner.dispose();
  }
});

test("worker-delivered invitations and password resets are single use and enforce staff permissions", async ({
  playwright,
  baseURL,
  browser,
}) => {
  test.skip(
    Boolean(process.env.E2E_SKIP_MAILPIT),
    "Use manual real-provider delivery checks on the deployed demo.",
  );
  const origin = new URL(baseURL!).origin;
  const owner = await playwright.request.newContext({ baseURL });
  const staff = await playwright.request.newContext({ baseURL });
  const email = `release-staff-${randomUUID()}@example.com`;
  try {
    await account(owner, origin, `release-owner-${randomUUID()}@example.com`);
    const invitation = await owner.post("/api/v1/invitations", {
      headers: { Origin: origin },
      data: { email, role: "warehouse_staff" },
    });
    expect(invitation.status(), await invitation.text()).toBe(201);
    const token = await mailLink(owner, email, "invite");
    await account(staff, origin, email, false);
    const context = await browser.newContext({
      baseURL,
      storageState: await staff.storageState(),
    });
    try {
      const page = await context.newPage();
      await page.goto("/invite/" + token);
      await page
        .getByRole("button", { name: "Accept invitation", exact: true })
        .click();
      await expect(page).toHaveURL(/\/dashboard$/);
      const replay = await context.request.post("/api/v1/invitations/accept", {
        headers: { Origin: origin },
        data: { token },
      });
      expect(replay.status()).toBe(404);
      for (const path of [
        "/invoices",
        "/customers",
        "/audit-logs",
        "/members",
      ]) {
        expect((await context.request.get("/api/v1" + path)).status()).toBe(
          403,
        );
      }
      expect(
        (await context.request.get("/api/v1/inventory/balances")).status(),
      ).toBe(200);
      const reset = await context.request.post("/api/v1/auth/forgot-password", {
        headers: { Origin: origin },
        data: { email },
      });
      expect(reset.status()).toBe(202);
      const resetToken = await mailLink(owner, email, "reset-password");
      await page.goto("/reset-password/" + resetToken);
      await page
        .getByLabel("New password", { exact: true })
        .fill(password + "-changed");
      await page
        .getByLabel("Confirm password", { exact: true })
        .fill(password + "-changed");
      await page
        .getByRole("button", { name: "Reset password", exact: true })
        .click();
      await expect(page).toHaveURL(/\/login$/);
      expect((await context.request.get("/api/v1/auth/me")).status()).toBe(401);
      const reused = await owner.post("/api/v1/auth/reset-password", {
        headers: { Origin: origin },
        data: { token: resetToken, password: password + "-changed" },
      });
      expect(reused.status()).toBe(400);
      const login = await staff.post("/api/v1/auth/login", {
        headers: { Origin: origin },
        data: { email, password: password + "-changed" },
      });
      expect(login.status()).toBe(200);
    } finally {
      await context.close();
    }
  } finally {
    await owner.dispose();
    await staff.dispose();
  }
});
