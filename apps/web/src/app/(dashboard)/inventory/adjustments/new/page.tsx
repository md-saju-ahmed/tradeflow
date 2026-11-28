import Link from "next/link";
import { AdjustmentForm } from "@/components/adjustment-form";
import { CatalogDenied } from "@/components/catalog-denied";
import { authenticatedGet, currentAccount } from "@/lib/current-account";

type Choice = {
  id: string;
  name: string;
  code?: string;
  sku?: string;
  unit?: string;
};

async function choices(path: string): Promise<Choice[]> {
  const result: Choice[] = [];
  while (true) {
    const response = await authenticatedGet(
      `${path}?status=active&offset=${result.length}`,
    );
    if (!response.ok)
      throw new Error("Unable to load stock adjustment options.");
    const page: { items: Choice[]; has_more: boolean } = await response.json();
    result.push(...page.items);
    if (!page.has_more) return result;
  }
}

export default async function NewAdjustment() {
  const { role } = await currentAccount();
  if (role !== "owner" && role !== "manager" && role !== "warehouse_staff") {
    return <CatalogDenied href="/inventory" label="Back to stock movements" />;
  }
  const [warehouses, products] = await Promise.all([
    choices("/warehouses"),
    choices("/products"),
  ]);
  return (
    <section className="space-y-5">
      <Link href="/inventory" className="text-sm text-primary underline">
        Back to stock movements
      </Link>
      <h1 className="text-3xl font-semibold">New stock adjustment</h1>
      {warehouses.length && products.length ? (
        <AdjustmentForm
          warehouses={warehouses.map(({ id, name, code }) => ({
            id,
            label: `${name} (${code})`,
          }))}
          products={products.map(({ id, name, sku, unit }) => ({
            id,
            label: `${name} (${sku}) · ${unit}`,
          }))}
        />
      ) : (
        <p>
          An active{" "}
          <Link href="/warehouses" className="text-primary underline">
            warehouse
          </Link>{" "}
          and{" "}
          <Link href="/products" className="text-primary underline">
            product
          </Link>{" "}
          are required.
        </p>
      )}
    </section>
  );
}
