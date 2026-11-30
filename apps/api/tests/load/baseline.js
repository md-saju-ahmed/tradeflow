import { check, sleep } from "k6";
import { base, request, json, login, summary } from "./common.js";

const paths = [
  "/dashboard",
  "/products",
  "/warehouses",
  "/customers",
  "/suppliers",
  "/purchase-orders",
  "/sales-orders",
  "/invoices",
  "/inventory/balances",
  "/reports/sales",
  "/reports/inventory-valuation",
  "/audit-logs",
];
export const options = {
  vus: Number(__ENV.VUS || 10),
  duration: __ENV.DURATION || "60s",
  thresholds: {
    checks: ["rate==1"],
    "http_req_failed{kind:read}": ["rate==0"],
    "http_req_duration{kind:read}": ["p(95)<500"],
    ...Object.fromEntries(
      paths.map((path) => [`http_req_duration{name:${path}}`, ["p(95)<500"]]),
    ),
  },
};

export function setup() {
  const cookie = login();
  const products = json(request("GET", "/products", undefined, cookie));
  if (products.items.length !== 25 || !products.has_more)
    throw new Error("Seed the populated demo before benchmarking.");
  console.log(
    `Authenticated read baseline: ${base}, ${options.vus} VUs, ${options.duration}; seeded 100-product tenant.`,
  );
  return { cookie };
}

export default function ({ cookie }) {
  const path = paths[(__ITER + __VU) % paths.length];
  const response = request("GET", path, undefined, cookie, undefined, {
    kind: "read",
    name: path,
  });
  check(response, {
    "authenticated read returns 200": (r) => r.status === 200,
  });
  sleep(0.1);
}

export function handleSummary(data) {
  return summary(data, "baseline");
}
