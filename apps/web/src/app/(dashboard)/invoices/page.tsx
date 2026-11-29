import Form from "next/form";
import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { authenticatedGet } from "@/lib/current-account";
import {
  invoiceNumber,
  invoiceStatus,
  type InvoiceListItem,
} from "@/lib/invoices";
import { purchaseAmount, purchaseDate } from "@/lib/purchases";

export default async function Invoices(props: PageProps<"/invoices">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <InvoicesContent {...props} />
    </Suspense>
  );
}

async function InvoicesContent({ searchParams }: PageProps<"/invoices">) {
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
  if (response.status === 403)
    return (
      <PermissionDenied description="Your role does not have access to invoices." />
    );
  if (!response.ok) throw new Error("Unable to load invoices.");
  const { items, has_more }: { items: InvoiceListItem[]; has_more: boolean } =
    await response.json();
  const link = (n: number) =>
    "/invoices?" + new URLSearchParams({ search, page: String(n) });

  return (
    <section className="transaction-page space-y-7">
      <div>
        <p className="transaction-eyebrow">Billing & payments</p>
        <h1 className="transaction-title">Invoices</h1>
        <p className="transaction-description">
          Keep issued invoices, payments, and outstanding balances in view.
        </p>
      </div>
      <Form key={search} action="/invoices" className="transaction-filters">
        <div className="grid gap-1">
          <label htmlFor="invoice-search" className="text-sm font-medium">
            Customer or invoice number
          </label>
          <Input
            id="invoice-search"
            name="search"
            type="search"
            defaultValue={search}
            maxLength={160}
            className="min-h-11 w-full bg-white"
          />
        </div>
        <Button type="submit" className="transaction-button">
          Search
        </Button>
        {search && (
          <Button
            variant="ghost"
            className="transaction-button"
            render={<Link href="/invoices" />}
            nativeButton={false}
            role="link"
          >
            Clear filters
          </Button>
        )}
      </Form>
      {items.length ? (
        <div
          className="transaction-table-scroll"
          role="region"
          aria-label="Invoices table"
          tabIndex={0}
        >
          <table className="transaction-table">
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
                      className="transaction-link"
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
                    <Badge variant="outline" className="transaction-status">
                      {invoiceStatus(item)}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="transaction-empty">
          <h2>
            {search
              ? "No invoices match this search."
              : "No invoices have been issued yet."}
          </h2>
          <p>
            {search
              ? "Try another customer or invoice number."
              : "Issue an invoice from a closed sales order with fulfilled quantities."}
          </p>
        </div>
      )}
      {(page > 1 || has_more) && (
        <nav aria-label="Pagination" className="transaction-pagination">
          {page > 1 && (
            <Button
              variant="outline"
              className="transaction-button"
              render={<Link href={link(page - 1)} />}
              nativeButton={false}
              role="link"
            >
              Previous page
            </Button>
          )}
          <span>Page {page}</span>
          {has_more && (
            <Button
              variant="outline"
              className="transaction-button"
              render={<Link href={link(page + 1)} />}
              nativeButton={false}
              role="link"
            >
              Next page
            </Button>
          )}
        </nav>
      )}
    </section>
  );
}
