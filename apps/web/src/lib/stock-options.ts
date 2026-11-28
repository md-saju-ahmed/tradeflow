import { authenticatedGet } from "./current-account";

type Entry = {
  id: string;
  name: string;
  code?: string;
  sku?: string;
  unit?: string;
};

export async function activeEntries(
  path: "/warehouses" | "/products" | "/suppliers" | "/customers",
): Promise<Entry[]> {
  const entries: Entry[] = [];
  while (true) {
    const response = await authenticatedGet(
      `${path}?status=active&offset=${entries.length}`,
    );
    if (!response.ok) throw new Error("Unable to load stock form options.");
    const page: { items: Entry[]; has_more: boolean } = await response.json();
    entries.push(...page.items);
    if (!page.has_more) return entries;
  }
}

export async function stockOptions() {
  const [warehouses, products] = await Promise.all([
    activeEntries("/warehouses"),
    activeEntries("/products"),
  ]);
  return {
    warehouses: warehouses.map(({ id, name, code }) => ({
      id,
      label: `${name} (${code})`,
    })),
    products: products.map(({ id, name, sku, unit }) => ({
      id,
      label: `${name} (${sku}), ${unit}`,
    })),
  };
}
