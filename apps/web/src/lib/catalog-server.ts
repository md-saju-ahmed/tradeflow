import { notFound } from "next/navigation";
import { authenticatedGet } from "./current-account";
import type { Definition, Product } from "./catalog";

export async function productDetails(id: string): Promise<Product> {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) notFound();
  const response = await authenticatedGet("/products/" + id);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Unable to load the product.");
  return response.json();
}

export async function catalogDefinitions(
  kind: "categories" | "units",
): Promise<Definition[]> {
  const entries: Definition[] = [];
  while (true) {
    const result = await authenticatedGet(
      `/catalog/${kind}?offset=${entries.length}`,
    );
    if (!result.ok) throw new Error("Unable to load catalog entries.");
    const page: { items: Definition[]; has_more: boolean } =
      await result.json();
    entries.push(...page.items);
    if (!page.has_more) return entries;
  }
}
