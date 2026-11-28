import Link from "next/link";
import { CatalogDefinitions } from "@/components/catalog-definitions";
import { CatalogDenied } from "@/components/catalog-denied";
import { catalogDefinitions } from "@/lib/catalog-server";
import { currentAccount } from "@/lib/current-account";

export default async function Categories() {
  const account = await currentAccount();
  if (account.role !== "owner" && account.role !== "manager")
    return <CatalogDenied />;
  const [categories, units] = await Promise.all([
    catalogDefinitions("categories"),
    catalogDefinitions("units"),
  ]);
  return (
    <div className="space-y-5">
      <Link href="/products" className="text-sm text-primary underline">
        Back to products
      </Link>
      <h1 className="text-3xl font-semibold">Catalog settings</h1>
      <div className="grid gap-5 lg:grid-cols-2">
        <CatalogDefinitions
          kind="categories"
          title="Categories"
          singular="category"
          entries={categories}
        />
        <CatalogDefinitions
          kind="units"
          title="Units of measure"
          singular="unit"
          entries={units}
        />
      </div>
    </div>
  );
}
