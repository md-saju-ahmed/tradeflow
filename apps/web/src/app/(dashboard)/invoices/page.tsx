import Link from "next/link";
import { InvoiceDenied } from "@/components/invoice-denied";
import { authenticatedGet } from "@/lib/current-account";
import {
  invoiceNumber,
  invoiceStatus,
  type InvoiceListItem,
} from "@/lib/invoices";
import { purchaseAmount, purchaseDate } from "@/lib/purchases";

export default async function Invoices({
  searchParams,
}: PageProps<"/invoices">) {
  const params = await searchParams;
  const search =
    typeof params.search === "string" ? params.search.trim().slice(0, 160) : "";
  const requested = typeof params.page === "string" ? Number(params.page) : 1;
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 1_000_000
      ? requested
      : 1;
  const filters = new URLSearchParams({
    search,
    offset: String((page - 1) * 25),
  });
  const response = await authenticatedGet("/invoices?" + filters);
  if (response.status === 403) return <InvoiceDenied />;
  if (!response.ok) throw new Error("Unable to load invoices.");
  const { items, has_more }: { items: InvoiceListItem[]; has_more: boolean } =
    await response.json();
  const link = (n: number) =>
    "/invoices?" + new URLSearchParams({ search, page: String(n) });

  return (
    <section className="space-y-5">
      <h1 className="text-3xl font-semibold">Invoices</h1>
      <form action="/invoices" className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <label htmlFor="invoice-search" className="text-sm font-medium">
            Customer or invoice number
          </label>
          <input
            id="invoice-search"
            name="search"
            type="search"
            defaultValue={search}
            maxLength={160}
            className="min-h-11 rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
        <button
          type="submit"
          className="min-h-11 cursor-pointer rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Search
        </button>
      </form>
      {items.length ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {[
                  "Invoice",
                  "Customer",
                  "Issued (UTC)",
                  "Total",
                  "Payment status",
                ].map((label) => (
                  <th key={label} scope="col" className="px-4 py-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item) => (
                <tr key={item.id}>
                  <th scope="row" className="whitespace-nowrap px-4 py-3">
                    <Link
                      href={`/invoices/${item.id}`}
                      className="text-primary underline"
                    >
                      {invoiceNumber(item.invoice_number)}
                    </Link>
                  </th>
                  <td className="px-4 py-3">{item.customer}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <time dateTime={item.issued_at}>
                      {purchaseDate.format(new Date(item.issued_at))}
                    </time>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                    {purchaseAmount(item.total, item.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-muted px-2 py-1">
                      {invoiceStatus(item)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>
          {search
            ? "No invoices match this search."
            : "No invoices have been issued yet."}
        </p>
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
