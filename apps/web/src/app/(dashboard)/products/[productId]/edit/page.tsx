import Link from "next/link";
import { redirect } from "next/navigation";
import { CatalogDenied } from "@/components/catalog-denied";
import { ProductEditor } from "@/components/product-editor";
import { catalogDefinitions, productDetails } from "@/lib/catalog-server";
import { currentAccount } from "@/lib/current-account";

export default async function EditProduct({
  params,
}: PageProps<"/products/[productId]/edit">) {
  const account = await currentAccount();
  if (account.role !== "owner" && account.role !== "manager")
    return <CatalogDenied />;
  const { productId } = await params;
  const product = await productDetails(productId);
  if (product.status === "archived") redirect("/products/" + product.id);
  const [categories, units] = await Promise.all([
    catalogDefinitions("categories"),
    catalogDefinitions("units"),
  ]);
  return (
    <section className="space-y-5">
      <Link
        href={"/products/" + product.id}
        className="text-sm text-primary underline"
      >
        Back to product
      </Link>
      <h1 className="text-3xl font-semibold">Edit product</h1>
      <ProductEditor product={product} categories={categories} units={units} />
    </section>
  );
}
