import http from "k6/http";
import { check, fail } from "k6";
import { base, origin, request, json, login, uuid, summary } from "./common.js";

export const options = {
  vus: 1,
  iterations: 1,
  batch: 20,
  batchPerHost: 20,
  thresholds: { checks: ["rate==1"] },
};

export function setup() {
  const cookie = login();
  const suffix = uuid().slice(0, 8);
  const unit = json(request("GET", "/catalog/units", undefined, cookie))
    .items[0];
  const warehouse = json(
    request("GET", "/warehouses", undefined, cookie),
  ).items.find((w) => w.code === "DEMO-C");
  const customer = json(request("GET", "/customers", undefined, cookie))
    .items[0];
  const product = json(
    request(
      "POST",
      "/products",
      {
        name: `Demo concurrency ${suffix}`,
        sku: `LOAD-${suffix}`,
        unit_id: unit.id,
        cost_price: "5",
        selling_price: "10",
      },
      cookie,
    ),
    201,
  );
  json(
    request(
      "POST",
      "/inventory/adjustments",
      {
        product_id: product.id,
        warehouse_id: warehouse.id,
        quantity_delta: "10",
        reason: "Demo k6 concurrency fixture",
      },
      cookie,
    ),
    201,
  );
  const orders = [];
  for (let i = 0; i < 20; i++) {
    orders.push(
      json(
        request(
          "POST",
          "/sales-orders",
          {
            customer_id: customer.id,
            warehouse_id: warehouse.id,
            lines: [
              { product_id: product.id, quantity: "1", unit_price: "10" },
            ],
          },
          cookie,
        ),
        201,
      ).id,
    );
  }
  return { cookie, warehouse: warehouse.id, product: product.id, orders };
}

export default function (data) {
  const keys = data.orders.map(() => uuid());
  const requests = data.orders.map((order, i) => ({
    method: "POST",
    url: `${base}/api/v1/sales-orders/${order}/actions/confirm`,
    params: {
      headers: {
        Origin: origin,
        Cookie: data.cookie,
        "Idempotency-Key": keys[i],
      },
      timeout: "30s",
      responseCallback: http.expectedStatuses(200, 409),
      tags: { name: "concurrent_confirmation" },
    },
  }));
  const responses = http.batch(requests);
  check(responses, {
    "exactly 10 of 20 competing orders reserve the 10 available units": (
      rows,
    ) => rows.filter((r) => r.status === 200).length === 10,
    "all other competing orders return conflict": (rows) =>
      rows.filter((r) => r.status === 409).length === 10,
  });
  const winners = responses.flatMap((r, i) => (r.status === 200 ? [i] : []));
  const replays = http.batch(
    winners.flatMap((index) => [requests[index], requests[index]]),
  );
  check(replays, {
    "all duplicate confirmation retries replay the same order": (rows) =>
      rows.every(
        (r, i) =>
          r.status === 200 &&
          r.json("id") === data.orders[winners[Math.floor(i / 2)]],
      ),
  });
  const path = `/inventory/balances?warehouse_id=${data.warehouse}&product_id=${data.product}`;
  const balances = json(request("GET", path, undefined, data.cookie)).items;
  if (balances.length !== 1) fail("Expected one concurrency fixture balance.");
  check(balances[0], {
    "on hand is 10, reserved is 10, available is 0 after concurrent retries": (
      row,
    ) =>
      Number(row.on_hand_quantity) === 10 &&
      Number(row.reserved_quantity) === 10 &&
      Number(row.available_quantity) === 0,
  });
  const cancellations = data.orders.map((id) => ({
    method: "POST",
    url: `${base}/api/v1/sales-orders/${id}/actions/cancel`,
    params: {
      headers: {
        Origin: origin,
        Cookie: data.cookie,
        "Idempotency-Key": uuid(),
      },
      timeout: "30s",
      tags: { name: "cancel_fixture_order" },
    },
  }));
  check(http.batch(cancellations), {
    "all fixture orders cancel": (rows) => rows.every((r) => r.status === 200),
  });
  const released = json(request("GET", path, undefined, data.cookie)).items[0];
  check(released, {
    "cancellation releases reservations without changing physical stock": (
      row,
    ) =>
      Number(row.on_hand_quantity) === 10 &&
      Number(row.reserved_quantity) === 0 &&
      Number(row.available_quantity) === 10,
  });
}

export function handleSummary(data) {
  return summary(data, "concurrency");
}
