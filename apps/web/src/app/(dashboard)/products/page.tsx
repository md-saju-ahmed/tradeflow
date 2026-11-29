import Form from "next/form";
import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import Link from "next/link";
import { PackageSearch, Plus, Search, Settings2 } from "lucide-react";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { price, type ProductPage } from "@/lib/catalog";
import { catalogDefinitions } from "@/lib/catalog-server";
import { authenticatedGet, currentAccount } from "@/lib/current-account";

export default async function Products(props: PageProps<"/products">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <ProductsContent {...props} />
    </Suspense>
  );
}

async function ProductsContent({ searchParams }: PageProps<"/products">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 120) : "";
  const status =
    params.status === "all" || params.status === "archived"
      ? params.status
      : "active";
  const category =
    typeof params.category_id === "string" &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(params.category_id)
      ? params.category_id
      : "";
  const requestedPage =
    typeof params.page === "string" ? Number(params.page) : 1;
  const page =
    Number.isSafeInteger(requestedPage) &&
    requestedPage >= 1 &&
    requestedPage <= 1_000_000
      ? requestedPage
      : 1;
  const filters = new URLSearchParams({ q, status });
  if (category) filters.set("category_id", category);
  const [response, categories, account] = await Promise.all([
    authenticatedGet(`/products?${filters}&offset=${(page - 1) * 25}`),
    catalogDefinitions("categories"),
    currentAccount(),
  ]);
  if (!response.ok) throw new Error("Unable to load products.");
  const result: ProductPage = await response.json();
  const canManage = account.role === "owner" || account.role === "manager";
  const columns = [
    "SKU",
    "Product",
    "Category",
    "Selling price",
    ...(canManage ? ["Cost price"] : []),
    "Status",
  ];
  const pageLink = (number: number) => `/products?${filters}&page=${number}`;
  const hasFilters = q || category || status !== "active";

  return (
    <section className="products-page" aria-labelledby="products-title">
      <header className="products-heading">
        <div>
          <p className="products-eyebrow">Your product catalog</p>
          <h1 id="products-title">Products</h1>
          <p className="products-description">
            Keep your products, categories, and pricing in one place.
          </p>
        </div>
        {canManage && (
          <div className="products-actions">
            <Link
              className="products-button products-button-secondary"
              href="/products/categories"
            >
              <Settings2 size={16} aria-hidden="true" />
              Catalog settings
            </Link>
            <Link className="products-button" href="/products/new">
              <Plus size={16} aria-hidden="true" />
              New product
            </Link>
          </div>
        )}
      </header>
      <div className="products-panel">
        <Form
          key={filters.toString()}
          action="/products"
          className="products-filters"
          aria-label="Product filters"
        >
          <label className="products-search">
            Search products
            <span className="products-field">
              <Search size={18} aria-hidden="true" />
              <Input
                name="q"
                defaultValue={q}
                placeholder="Name or SKU"
                maxLength={120}
              />
            </span>
          </label>
          <label>
            Category
            <span className="products-field">
              <CatalogSelect
                name="category_id"
                label="Category"
                defaultValue={category}
                options={[
                  { value: "", label: "All categories" },
                  ...categories.map((entry) => ({
                    value: entry.id,
                    label: entry.name,
                  })),
                ]}
              />
            </span>
          </label>
          <label>
            Status
            <span className="products-field">
              <CatalogSelect
                name="status"
                label="Status"
                defaultValue={status}
                options={[
                  { value: "active", label: "Active" },
                  { value: "archived", label: "Archived" },
                  { value: "all", label: "All statuses" },
                ]}
              />
            </span>
          </label>
          <Button type="submit" className="products-button">
            Apply filters
          </Button>
          {hasFilters && (
            <Link href="/products" className="products-text-link">
              Clear filters
            </Link>
          )}
        </Form>
        <div className="products-list-heading">
          <h2>Product catalog</h2>
          <p>
            {result.items.length}{" "}
            {result.items.length === 1 ? "product" : "products"} on this page
          </p>
        </div>
        {result.items.length ? (
          <div
            className="products-table-scroll"
            role="region"
            aria-label="Product list"
            tabIndex={0}
          >
            <table className="products-table">
              <caption className="sr-only">
                Products matching the selected filters
              </caption>
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className={
                        column.endsWith("price") ? "products-price" : undefined
                      }
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.items.map((product) => (
                  <tr key={product.id}>
                    <td className="products-sku">{product.sku}</td>
                    <th scope="row" className="products-name">
                      <Link href={"/products/" + product.id}>
                        {product.name}
                      </Link>
                    </th>
                    <td className="products-category">
                      {product.category ?? "Uncategorized"}
                    </td>
                    <td className="products-price">
                      {price(product.selling_price, product.currency)}
                    </td>
                    {canManage && (
                      <td className="products-price">
                        {product.cost_price === undefined
                          ? "—"
                          : price(product.cost_price, product.currency)}
                      </td>
                    )}
                    <td>
                      <Badge
                        className={`products-status products-status-${product.status}`}
                      >
                        {product.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="products-empty">
            <span className="products-empty-icon">
              <PackageSearch size={28} aria-hidden="true" />
            </span>
            <h3>
              {hasFilters || page > 1
                ? "No products match these filters."
                : "No active products yet."}
            </h3>
            <p>
              {hasFilters || page > 1
                ? "Try another search or adjust your category and status filters."
                : "Your active products will appear here, ready for your next order."}
            </p>
            {hasFilters || page > 1 ? (
              <Link
                href="/products"
                className="products-button products-button-secondary"
              >
                Clear filters
              </Link>
            ) : canManage ? (
              <Link href="/products/new" className="products-button">
                <Plus size={16} aria-hidden="true" />
                New product
              </Link>
            ) : null}
          </div>
        )}
        <footer className="products-footer">
          <p>25 products per page</p>
          <nav aria-label="Pagination">
            {page > 1 && (
              <Link
                className="products-button products-button-secondary"
                href={pageLink(page - 1)}
              >
                Previous page
              </Link>
            )}
            <span aria-current="page">Page {page}</span>
            {result.has_more && (
              <Link
                className="products-button products-button-secondary"
                href={pageLink(page + 1)}
              >
                Next page
              </Link>
            )}
          </nav>
        </footer>
      </div>
    </section>
  );
}
