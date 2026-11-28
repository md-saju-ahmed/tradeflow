import Link from "next/link";
import { CatalogDenied } from "@/components/catalog-denied";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import {
  purchaseAmount,
  purchaseDate,
  purchaseNumber,
  purchaseStatuses,
  type Purchase,
} from "@/lib/purchases";

export default async function PurchaseOrders({
  searchParams,
}: PageProps<"/purchase-orders">) {
  const params = await searchParams;
  const status =
    typeof params.status === "string" &&
    Object.hasOwn(purchaseStatuses, params.status)
      ? params.status
      : "";
  const requested = typeof params.page === "string" ? Number(params.page) : 1;
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 1_000_000
      ? requested
      : 1;
  const filters = new URLSearchParams({ offset: String((page - 1) * 25) });
  if (status) filters.set("status", status);
  const [response, { role }] = await Promise.all([
    authenticatedGet("/purchase-orders?" + filters),
    currentAccount(),
  ]);
  if (response.status === 403)
    return <CatalogDenied href="/dashboard" label="Back to dashboard" />;
  if (!response.ok) throw new Error("Unable to load purchase orders.");
  const { items, has_more }: { items: Purchase[]; has_more: boolean } =
    await response.json();
  const management = role === "owner" || role === "manager";
  const pageLink = (number: number) =>
    "/purchase-orders?" + new URLSearchParams({ status, page: String(number) });
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Purchase orders</h1>
        {management && (
          <Link
            href="/purchase-orders/new"
            className="rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground"
          >
            New purchase order
          </Link>
        )}
      </header>
      <form
        action="/purchase-orders"
        className="flex flex-wrap items-end gap-3"
      >
        <div className="grid gap-1">
          <label
            htmlFor="purchase-status-filter"
            className="text-sm font-medium"
          >
            Status
          </label>
          <select
            id="purchase-status-filter"
            name="status"
            defaultValue={status}
            className="min-h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="">All statuses</option>
            {Object.entries(purchaseStatuses).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Apply filters
        </button>
      </form>
      {items.length ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {[
                  "Order",
                  "Warehouse",
                  ...(management ? ["Supplier", "Total"] : []),
                  "Status",
                  "Created (UTC)",
                ].map((label) => (
                  <th scope="col" key={label} className="px-4 py-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((order) => (
                <tr key={order.id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    <Link
                      href={"/purchase-orders/" + order.id}
                      className="text-primary underline"
                    >
                      {purchaseNumber(order.order_number)}
                    </Link>
                  </th>
                  <td className="px-4 py-3">{order.warehouse}</td>
                  {management && (
                    <>
                      <td className="px-4 py-3">{order.supplier}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {order.total && order.currency
                          ? purchaseAmount(order.total, order.currency)
                          : "—"}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-3">
                    <span className="rounded bg-muted px-2 py-1">
                      {purchaseStatuses[order.status]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <time dateTime={order.created_at}>
                      {purchaseDate.format(new Date(order.created_at))}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No purchase orders match these filters.</p>
      )}
      {(page > 1 || has_more) && (
        <nav className="flex gap-4 text-sm" aria-label="Pagination">
          {page > 1 && (
            <Link href={pageLink(page - 1)} className="text-primary underline">
              Previous page
            </Link>
          )}
          <span>Page {page}</span>
          {has_more && (
            <Link href={pageLink(page + 1)} className="text-primary underline">
              Next page
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
