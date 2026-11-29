import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Account, OrganizationChoice } from "./identity";

export async function authenticatedGet(path: string): Promise<Response> {
  const token = (await cookies()).get("tradeflow_session");
  if (!token) redirect("/login");

  const api = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";
  const result = await fetch(`${api}/api/v1${path}`, {
    headers: { cookie: `tradeflow_session=${encodeURIComponent(token.value)}` },
    cache: "no-store",
  });
  if (result.status === 401) redirect("/login");
  return result;
}

export async function optionalCurrentAccount(): Promise<Account | null> {
  const token = (await cookies()).get("tradeflow_session");
  if (!token) return null;

  const api = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:8000";
  const result = await fetch(`${api}/api/v1/auth/me`, {
    headers: { cookie: `tradeflow_session=${encodeURIComponent(token.value)}` },
    cache: "no-store",
  });
  if (result.status === 401) return null;
  if (!result.ok) throw new Error("Unable to load the account.");
  return result.json();
}

export async function currentAccount(): Promise<Account> {
  const account = await optionalCurrentAccount();
  if (!account) redirect("/login");
  return account;
}

export async function organizationChoices(): Promise<OrganizationChoice[]> {
  const result = await authenticatedGet("/organizations/choices");
  if (!result.ok) throw new Error("Unable to load organizations.");
  return result.json();
}
