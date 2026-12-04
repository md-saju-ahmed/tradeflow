import { notifySessionChanged } from "./session-events";

export const roleLabels = {
  owner: "Owner",
  manager: "Manager",
  sales_staff: "Sales Staff",
  warehouse_staff: "Warehouse Staff",
} as const;

export function invitationToken(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value)
    ? value
    : undefined;
}

export type Account = {
  name: string;
  email: string;
  role: keyof typeof roleLabels | null;
  organization_id: string | null;
  organization_name: string | null;
  organization_currency: string | null;
};

export type OrganizationChoice = {
  id: string;
  name: string;
  role: keyof typeof roleLabels;
};

export async function identityRequest(
  path: string,
  method: string,
  body?: Record<string, string | boolean>,
  headers?: Record<string, string>,
) {
  const result = await fetch(`/api/v1${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = result.status === 204 ? null : await result.json();
  if (!result.ok) {
    throw new Error(payload?.error?.message ?? "Please try again.");
  }
  if (
    method === "POST" &&
    ["/auth/login", "/auth/register", "/auth/logout"].includes(path)
  ) {
    notifySessionChanged();
  }
  return payload;
}
