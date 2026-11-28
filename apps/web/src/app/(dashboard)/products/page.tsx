import Link from "next/link";
import { price, type ProductPage } from "@/lib/catalog";
import { catalogDefinitions } from "@/lib/catalog-server";
import { authenticatedGet, currentAccount } from "@/lib/current-account";

const input =
  "min-h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary";

export default async function Products({
  searchParams,
}: PageProps<"/products">) {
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

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Products</h1>
        {canManage && (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              className="text-sm text-primary underline"
              href="/products/categories"
            >
              Catalog settings
            </Link>
            <Link
              className="rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground"
              href="/products/new"
            >
              New product
            </Link>
          </div>
        )}
      </header>
      <form action="/products" className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium">
          Search products
          <input
            className={input}
            name="q"
            defaultValue={q}
            placeholder="Name or SKU"
            maxLength={120}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Category
          <select
            className={input}
            name="category_id"
            defaultValue={category}
            aria-label="Category"
          >
            <option value="">All categories</option>
            {categories.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Status
          <select
            className={input}
            name="status"
            defaultValue={status}
            aria-label="Status"
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
            <option value="all">All statuses</option>
          </select>
        </label>
        <button
          type="submit"
          className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Apply filters
        </button>
        {(q || category || status !== "active") && (
          <Link
            href="/products"
            className="self-center text-sm text-primary underline"
          >
            Clear filters
          </Link>
        )}
      </form>
      {result.items.length ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col" className="px-4 py-3">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {result.items.map((product) => (
                <tr key={product.id}>
                  <td className="px-4 py-3">{product.sku}</td>
                  <th scope="row" className="px-4 py-3 font-medium">
                    <Link
                      href={"/products/" + product.id}
                      className="text-primary underline"
                    >
                      {product.name}
                    </Link>
                  </th>
                  <td className="px-4 py-3">
                    {product.category ?? "Uncategorized"}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {price(product.selling_price, product.currency)}
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 tabular-nums">
                      {product.cost_price === undefined
                        ? "—"
                        : price(product.cost_price, product.currency)}
                    </td>
                  )}
                  <td className="px-4 py-3 capitalize">{product.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No products match these filters.</p>
      )}
      {(page > 1 || result.has_more) && (
        <nav aria-label="Pagination" className="flex gap-4 text-sm">
          {page > 1 && (
            <Link className="text-primary underline" href={pageLink(page - 1)}>
              Previous page
            </Link>
          )}
          <span>Page {page}</span>
          {result.has_more && (
            <Link className="text-primary underline" href={pageLink(page + 1)}>
              Next page
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
