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
    <div className="catalog-route space-y-6">
      <Link href="/products" className="products-text-link">
        Back to products
      </Link>
      <h1 className="catalog-title">Catalog settings</h1>
      <p className="products-description">
        Organize your catalog with categories and units of measure.
      </p>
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
