import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { ProductEditor } from "@/components/products/product-editor";
import { catalogDefinitions } from "@/lib/catalog-server";
import { currentAccount } from "@/lib/current-account";

export default async function NewProduct() {
  const account = await currentAccount();
  if (account.role !== "owner" && account.role !== "manager")
    return <PermissionDenied href="/products" label="Back to products" />;
  const [categories, units] = await Promise.all([
    catalogDefinitions("categories"),
    catalogDefinitions("units"),
  ]);
  return (
    <section className="catalog-route space-y-6">
      <Link href="/products" className="products-text-link">
        Back to products
      </Link>
      <h1 className="catalog-title">New product</h1>
      <p className="products-description">
        Add a product to your catalog. Prices use your organization currency.
      </p>
      {units.length ? (
        <ProductEditor categories={categories} units={units} />
      ) : (
        <p>
          Add a{" "}
          <Link href="/products/categories" className="products-text-link">
            unit of measure
          </Link>{" "}
          before creating a product.
        </p>
      )}
    </section>
  );
}
