import Link from "next/link";
import { redirect } from "next/navigation";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { ProductEditor } from "@/components/products/product-editor";
import { catalogDefinitions, productDetails } from "@/lib/catalog-server";
import { currentAccount } from "@/lib/current-account";

export default async function EditProduct({
  params,
}: PageProps<"/products/[productId]/edit">) {
  const account = await currentAccount();
  if (account.role !== "owner" && account.role !== "manager")
    return <PermissionDenied href="/products" label="Back to products" />;
  const { productId } = await params;
  const product = await productDetails(productId);
  if (product.status === "archived") redirect("/products/" + product.id);
  const [categories, units] = await Promise.all([
    catalogDefinitions("categories"),
    catalogDefinitions("units"),
  ]);
  return (
    <section className="catalog-route space-y-6">
      <Link href={"/products/" + product.id} className="products-text-link">
        Back to product
      </Link>
      <h1 className="catalog-title">Edit product</h1>
      <p className="products-description">
        Update product details and pricing. Existing order history stays
        unchanged.
      </p>
      <ProductEditor product={product} categories={categories} units={units} />
    </section>
  );
}
