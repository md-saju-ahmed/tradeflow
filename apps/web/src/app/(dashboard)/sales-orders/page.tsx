import Link from "next/link";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { purchaseAmount, purchaseDate } from "@/lib/purchases";
import { salesNumber, salesStatuses, type Sale } from "@/lib/sales";

export default async function SalesOrders({
  searchParams,
}: PageProps<"/sales-orders">) {
  const params = await searchParams;
  const status =
    typeof params.status === "string" &&
    (Object.hasOwn(salesStatuses, params.status) ||
      params.status === "awaiting_fulfillment")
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
    authenticatedGet("/sales-orders?" + filters),
    currentAccount(),
  ]);
  if (!response.ok) throw new Error("Unable to load sales orders.");
  const { items, has_more }: { items: Sale[]; has_more: boolean } =
    await response.json();
  const financial = role !== "warehouse_staff";
  const link = (n: number) =>
    "/sales-orders?" + new URLSearchParams({ status, page: String(n) });
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Sales orders</h1>
        {financial && (
          <Link
            href="/sales-orders/new"
            className="rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground"
          >
            New sales order
          </Link>
        )}
      </header>
      <form action="/sales-orders" className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <label htmlFor="sales-status" className="text-sm font-medium">
            Status
          </label>
          <select
            id="sales-status"
            name="status"
            defaultValue={status}
            className="min-h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="">All statuses</option>
            <option value="awaiting_fulfillment">Awaiting fulfillment</option>
            {Object.entries(salesStatuses).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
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
                  ...(financial ? ["Customer", "Total"] : []),
                  "Status",
                  "Created (UTC)",
                ].map((name) => (
                  <th key={name} scope="col" className="px-4 py-3">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item) => (
                <tr key={item.id}>
                  <th scope="row" className="px-4 py-3">
                    <Link
                      href={"/sales-orders/" + item.id}
                      className="text-primary underline"
                    >
                      {salesNumber(item.order_number)}
                    </Link>
                  </th>
                  <td className="px-4 py-3">{item.warehouse}</td>
                  {financial && (
                    <>
                      <td className="px-4 py-3">{item.customer}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {item.total && item.currency
                          ? purchaseAmount(item.total, item.currency)
                          : "—"}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-3">
                    <span className="rounded bg-muted px-2 py-1">
                      {salesStatuses[item.status]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <time dateTime={item.created_at}>
                      {purchaseDate.format(new Date(item.created_at))}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No sales orders match these filters.</p>
      )}
      {(page > 1 || has_more) && (
        <nav aria-label="Pagination" className="flex gap-4 text-sm">
          {page > 1 && (
            <Link href={link(page - 1)} className="text-primary underline">
              Previous page
            </Link>
          )}
          <span>Page {page}</span>
          {has_more && (
            <Link href={link(page + 1)} className="text-primary underline">
              Next page
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
