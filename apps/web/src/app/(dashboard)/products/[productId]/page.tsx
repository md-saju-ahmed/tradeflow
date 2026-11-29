import Link from "next/link";
import { ArchiveProduct } from "@/components/products/product-editor";
import { price } from "@/lib/catalog";
import { productDetails } from "@/lib/catalog-server";

export default async function ProductDetail({
  params,
}: PageProps<"/products/[productId]">) {
  const product = await productDetails((await params).productId);
  const canEdit =
    product.cost_price !== undefined && product.status === "active";
  return (
    <section className="catalog-route space-y-6">
      <Link href="/products" className="products-text-link">
        Back to products
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="catalog-title break-words">{product.name}</h1>
          <p className="mt-1 text-muted-foreground">SKU {product.sku}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={"/products/" + product.id + "/edit"}
              className="products-button products-button-secondary"
            >
              Edit product
            </Link>
            <ArchiveProduct id={product.id} name={product.name} />
          </div>
        )}
      </header>
      <dl className="catalog-attributes divide-y">
        {[
          ["Status", product.status === "active" ? "Active" : "Archived"],
          ["Category", product.category ?? "Uncategorized"],
          ["Unit of measure", product.unit],
          ["Selling price", price(product.selling_price, product.currency)],
          ...(product.cost_price === undefined
            ? []
            : [["Cost price", price(product.cost_price, product.currency)]]),
          ["Description", product.description || "No description"],
        ].map(([label, value]) => (
          <div
            key={label}
            className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <nav
        aria-label="Product inventory"
        className="flex flex-wrap gap-4 text-sm text-primary"
      >
        <Link
          href={`/inventory/balances?product_id=${product.id}`}
          className="products-button products-button-secondary"
        >
          Stock balances
        </Link>
        <Link
          href={`/inventory?product_id=${product.id}`}
          className="products-button products-button-secondary"
        >
          Stock movements
        </Link>
      </nav>
    </section>
  );
}
