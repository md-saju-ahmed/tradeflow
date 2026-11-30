import http from "k6/http";
import { fail } from "k6";

export const base = (__ENV.BASE_URL || "http://web:3000").replace(/\/$/, "");
export const origin = __ENV.WEB_ORIGIN || "http://localhost:3000";

export function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const value = Math.floor(Math.random() * 16);
    return (c === "x" ? value : (value & 3) | 8).toString(16);
  });
}

export function request(method, path, data, cookie, key = uuid(), tags = {}) {
  return http.request(
    method,
    base + "/api/v1" + path,
    data === undefined ? null : JSON.stringify(data),
    {
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        "Idempotency-Key": key,
        ...(cookie ? { Cookie: cookie } : {}),
      },
      timeout: "15s",
      tags,
    },
  );
}

export function json(response, status = 200) {
  if (response.status !== status)
    fail(`Setup request failed: HTTP ${response.status}`);
  return response.json();
}

export function login() {
  if (!__ENV.DEMO_EMAIL || !__ENV.DEMO_PASSWORD)
    fail("Set DEMO_EMAIL and DEMO_PASSWORD for the seeded demo tenant.");
  const response = request("POST", "/auth/login", {
    email: __ENV.DEMO_EMAIL,
    password: __ENV.DEMO_PASSWORD,
  });
  json(response);
  const cookie =
    "tradeflow_session=" + response.cookies.tradeflow_session[0].value;
  const choices = json(
    request("GET", "/organizations/choices", undefined, cookie),
  );
  const demo = choices.find(
    (choice) => choice.name === "[DEMO] TradeFlow Supply",
  );
  if (!demo || demo.role !== "owner")
    fail("The load test requires the dedicated seeded demo Owner.");
  const switched = request(
    "POST",
    "/organizations/switch",
    { organization_id: demo.id },
    cookie,
  );
  if (switched.status !== 204) fail("Could not switch to the sample tenant.");
  return cookie;
}

export function summary(data, name) {
  return {
    [`/results/${name}.json`]: JSON.stringify(data, null, 2),
    stdout: JSON.stringify(data.metrics, null, 2) + "\n",
  };
}
