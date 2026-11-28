import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Account } from "./identity";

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

export async function currentAccount(): Promise<Account> {
  const result = await authenticatedGet("/auth/me");
  if (!result.ok) throw new Error("Unable to load the account.");
  return result.json();
}
