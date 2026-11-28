import Link from "next/link";
import { CatalogDenied } from "@/components/catalog-denied";
import { ProductEditor } from "@/components/product-editor";
import { catalogDefinitions } from "@/lib/catalog-server";
import { currentAccount } from "@/lib/current-account";

export default async function NewProduct() {
  const account = await currentAccount();
  if (account.role !== "owner" && account.role !== "manager")
    return <CatalogDenied />;
  const [categories, units] = await Promise.all([
    catalogDefinitions("categories"),
    catalogDefinitions("units"),
  ]);
  return (
    <section className="space-y-5">
      <Link href="/products" className="text-sm text-primary underline">
        Back to products
      </Link>
      <h1 className="text-3xl font-semibold">New product</h1>
      {units.length ? (
        <ProductEditor categories={categories} units={units} />
      ) : (
        <p>
          Add a{" "}
          <Link href="/products/categories" className="text-primary underline">
            unit of measure
          </Link>{" "}
          before creating a product.
        </p>
      )}
    </section>
  );
}
