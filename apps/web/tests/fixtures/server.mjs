import http from "node:http";
import { apiURL } from "./urls.mjs";

const org = "10000000-0000-0000-0000-000000000001";
const choices = Array.from({ length: 30 }, (_, i) => ({
  id: i ? `10000000-0000-0000-0000-${String(i + 1).padStart(12, "0")}` : org,
  name: `Workspace ${String(i).padStart(2, "0")}`,
  role: "owner",
}));
const roles = ["owner", "manager", "sales_staff", "warehouse_staff"];
const members = Array.from({ length: 12 }, (_, i) => ({
  id: `20000000-0000-0000-0000-${String(i + 1).padStart(12, "0")}`,
  name: i ? `Teammate ${i}` : "Alex Morgan",
  email: `member${i}@example.test`,
  role: i ? "sales_staff" : "owner",
  status: "active",
}));
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, apiURL);
  const path = url.pathname.replace("/api/v1", "");
  const session =
    (req.headers.cookie ?? "").match(/tradeflow_session=([^;]+)/)?.[1] ??
    "owner";
  const role = roles.includes(session) ? session : "owner";
  const onboarding = session === "new" || session === "choose";
  res.setHeader("Content-Type", "application/json");
  const send = (body, status = 200) => {
    res.statusCode = status;
    res.end(JSON.stringify(body));
  };
  if (path === "/auth/me" && session === "expired")
    return send({ error: { message: "Sign in to continue." } }, 401);
  if (path === "/auth/login" && req.method === "POST") {
    res.setHeader(
      "Set-Cookie",
      "tradeflow_session=owner; Path=/; HttpOnly; SameSite=Lax",
    );
    return send({ organization_name: "Workspace 00" });
  }
  if (path === "/auth/logout" && req.method === "POST") {
    res.setHeader(
      "Set-Cookie",
      "tradeflow_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax",
    );
    res.writeHead(204);
    return res.end();
  }
  if (path === "/auth/me")
    return send({
      name: "Alex Morgan",
      email: "alex@example.test",
      role: onboarding ? null : role,
      organization_id: onboarding ? null : org,
      organization_name: onboarding ? null : "Workspace 00",
      organization_currency: "USD",
    });
  if (path === "/organizations/choices")
    return send(session === "new" ? [] : choices.map((c) => ({ ...c, role })));
  if (path === "/notifications")
    return send({ items: [], unread_count: 0, has_more: false });
  if (path === "/dashboard")
    return send({
      sales_orders: { count: 0, pending: 0 },
      ...(role !== "sales_staff"
        ? { purchase_orders: { count: 0, pending: 0 }, low_stock_products: 0 }
        : {}),
      ...(["owner", "manager"].includes(role)
        ? {
            sales: [],
            purchases: [],
            valuation: { currency: "USD", total: "0" },
          }
        : {}),
      ...(role === "owner" ? { recent_activity: [] } : {}),
    });
  if (path === "/members" || path === "/invitations") {
    if (!["owner", "manager"].includes(role)) return send({}, 403);
    if (url.searchParams.get("offset") === "25")
      await new Promise((resolve) => setTimeout(resolve, 1500));
    return send({
      items:
        path === "/members"
          ? members
          : [
              {
                id: "invitation",
                email: "new-member@example.test",
                role: "sales_staff",
                expires_at: "2030-01-01T00:00:00Z",
              },
            ],
      has_more:
        !url.searchParams.has("offset") ||
        url.searchParams.get("offset") === "0",
    });
  }
  if (path === "/auth/notification-preferences")
    return send({ low_stock_email: false, order_email: true });
  if (path === "/customers" || path === "/suppliers" || path === "/invoices")
    return [
      "owner",
      "manager",
      ...(path === "/suppliers" ? [] : ["sales_staff"]),
    ].includes(role)
      ? send({ items: [], has_more: false })
      : send({}, 403);
  if (path === "/products" || path === "/warehouses")
    return send({ items: [], has_more: false });
  if (path === "/catalog/categories" || path === "/catalog/units")
    return send({ items: [], has_more: false });
  if (req.method !== "GET")
    return send(
      { error: { message: "Fixture request rejected. Try again." } },
      409,
    );
  return send({});
});

server.listen(Number(new URL(apiURL).port), "127.0.0.1");
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.close());
