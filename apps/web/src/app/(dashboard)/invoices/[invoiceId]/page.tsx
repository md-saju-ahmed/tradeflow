import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceActions } from "@/components/invoices/invoice-actions";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { quantity } from "@/lib/inventory";
import {
  invoiceNumber,
  invoiceStatus,
  type InvoiceDetail,
} from "@/lib/invoices";
import { purchaseAmount, purchaseDate } from "@/lib/purchases";
import { salesNumber } from "@/lib/sales";

export default async function Invoice({
  params,
}: PageProps<"/invoices/[invoiceId]">) {
  const { invoiceId } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(invoiceId))
    notFound();
  const [response, { role }] = await Promise.all([
    authenticatedGet("/invoices/" + invoiceId),
    currentAccount(),
  ]);
  if (response.status === 403)
    return (
      <PermissionDenied description="Your role does not have access to invoices." />
    );
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Unable to load the invoice.");
  const invoice: InvoiceDetail = await response.json();
  const { currency, snapshot } = invoice;
  const canVoid =
    invoice.payment_status === "unpaid" &&
    (role === "owner" || role === "manager");

  return (
    <section className="transaction-page space-y-7">
      <Link href="/invoices" className="transaction-back">
        Back to invoices
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <h1 className="transaction-title">
            {invoiceNumber(invoice.invoice_number)}
          </h1>
          <p className="text-sm text-muted-foreground">
            Issued{" "}
            <time dateTime={invoice.issued_at}>
              {purchaseDate.format(new Date(invoice.issued_at))} UTC
            </time>
          </p>
          <Badge variant="outline" className="transaction-status">
            {invoiceStatus(invoice)}
          </Badge>
        </div>
        <a
          href={`/api/v1/invoices/${invoice.id}/pdf`}
          download
          className="transaction-button transaction-primary"
        >
          Download PDF
        </a>
      </header>
      <p className="text-sm">
        Sales order{" "}
        <Link
          href={`/sales-orders/${invoice.sales_order_id}`}
          className="transaction-link"
        >
          {salesNumber(snapshot.order_number)}
        </Link>
      </p>
      {invoice.voided_at && (
        <p className="text-sm">
          Voided on{" "}
          <time dateTime={invoice.voided_at}>
            {purchaseDate.format(new Date(invoice.voided_at))} UTC
          </time>
          {invoice.replacement_invoice_id && (
            <>
              {" · "}
              <Link
                href={`/invoices/${invoice.replacement_invoice_id}`}
                className="transaction-link"
              >
                View replacement invoice
              </Link>
            </>
          )}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {(
          [
            ["From", snapshot.organization],
            ["Bill to", snapshot.customer],
          ] as const
        ).map(([label, party]) => (
          <section
            key={label}
            className="transaction-panel space-y-2 wrap-break-word"
          >
            <h2 className="text-sm text-muted-foreground">{label}</h2>
            <p className="font-medium">{party.name}</p>
            {party.contact_person && (
              <p className="text-sm">{party.contact_person}</p>
            )}
            {party.address && (
              <p className="text-sm whitespace-pre-line">{party.address}</p>
            )}
            {party.email && <p className="text-sm">{party.email}</p>}
            {party.phone && <p className="text-sm">{party.phone}</p>}
          </section>
        ))}
      </div>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Invoice lines</h2>
        <div
          className="transaction-table-scroll"
          role="region"
          aria-label="Invoices table"
          tabIndex={0}
        >
          <table className="transaction-table">
            <thead className="bg-muted">
              <tr>
                {["Product", "Quantity", "Unit price", "Line total"].map(
                  (label) => (
                    <th key={label} scope="col" className="px-4 py-3">
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {snapshot.lines.map((line) => (
                <tr key={line.id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    {line.product}
                    <div className="text-muted-foreground">{line.sku}</div>
                  </th>
                  <td className="px-4 py-3 tabular-nums">
                    {quantity(line.quantity)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                    {purchaseAmount(line.unit_price, currency)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                    {purchaseAmount(line.line_total, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t bg-muted font-semibold">
              <tr>
                <th scope="row" colSpan={3} className="px-4 py-3">
                  Total
                </th>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                  {purchaseAmount(invoice.total, currency)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Payment history</h2>
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div>
            <dt className="text-muted-foreground">Paid</dt>
            <dd className="font-medium">
              {purchaseAmount(invoice.paid_amount, currency)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Outstanding</dt>
            <dd className="font-medium">
              {purchaseAmount(invoice.outstanding_amount, currency)}
            </dd>
          </div>
        </dl>
        {invoice.payments.length ? (
          <ol className="transaction-history">
            {invoice.payments.map((payment) => (
              <li
                key={payment.id}
                className="space-y-1 py-3 text-sm wrap-break-word"
              >
                <p className="font-medium">
                  {purchaseAmount(payment.amount, currency)} · {payment.method}
                </p>
                <p>Reference {payment.reference}</p>
                <p className="text-muted-foreground">
                  <time dateTime={payment.payment_date}>
                    {payment.payment_date}
                  </time>
                  {" · Recorded by "}
                  {payment.recorded_by}
                </p>
                {payment.notes && (
                  <p className="whitespace-pre-line">{payment.notes}</p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No payments recorded.</p>
        )}
        {!invoice.voided_at && (
          <InvoiceActions
            id={invoice.id}
            currency={currency}
            outstanding={invoice.outstanding_amount}
            canVoid={canVoid}
          />
        )}
      </section>
    </section>
  );
}
