import { notFound } from "next/navigation";
import { authenticatedGet } from "./current-account";
import type { Contact, ContactKind } from "./contacts";

export function contactKind(value: string): ContactKind {
  if (value === "suppliers" || value === "customers") return value;
  notFound();
}

export async function loadContact(
  kind: ContactKind,
  id: string,
): Promise<Contact | null> {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) notFound();
  const response = await authenticatedGet(`/${kind}/${id}`);
  if (response.status === 403) return null;
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Unable to load contact.");
  return response.json();
}
