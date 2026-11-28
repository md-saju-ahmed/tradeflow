import Link from "next/link";
import { redirect } from "next/navigation";
import { reportButton, ReportDateFields } from "@/components/report-view";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { purchaseAmount, purchaseDate } from "@/lib/purchases";
import {
  reportDateFilters,
  reportDateQuery,
  reportRangeLabel,
  type CurrencyTotal,
} from "@/lib/reports";

type Counts = { count: number; pending: number };
type DashboardData = {
  sales_orders: Counts;
  purchase_orders?: Counts;
  sales?: CurrencyTotal[];
  purchases?: CurrencyTotal[];
  valuation?: CurrencyTotal;
  low_stock_products?: number;
  recent_activity?: {
    id: string;
    action: string;
    created_at: string;
    actor: string;
  }[];
};

export default async function Dashboard({
  searchParams,
}: PageProps<"/dashboard">) {
  const filters = reportDateFilters(await searchParams);
  const start = filters.get("start");
  const end = filters.get("end");
  const invalidRange = start && end && start > end;
  const [{ name, role, organization_currency: currency }, response] =
    await Promise.all([
      currentAccount(),
      invalidRange ? null : authenticatedGet(`/dashboard?${filters}`),
    ]);
  if (!role) redirect("/onboarding");
  if (response && !response.ok)
    throw new Error("Unable to load the dashboard.");
  const data: DashboardData | null = response ? await response.json() : null;
  const totals = (items: CurrencyTotal[]) =>
    items.length
      ? items.map(({ total, currency }) => purchaseAmount(total, currency))
      : [currency ? purchaseAmount("0", currency) : "0"];
  const metrics = data
    ? [
        {
          label: "Sales orders created",
          values: [data.sales_orders.count],
          href: "/sales-orders",
        },
        ...(data.purchase_orders
          ? [
              {
                label: "Purchase orders created",
                values: [data.purchase_orders.count],
                href: "/purchase-orders",
              },
            ]
          : []),
        ...(data.sales
          ? [
              {
                label: "Recorded sales",
                values: totals(data.sales),
                href: `/reports/sales?${reportDateQuery(filters)}`,
              },
            ]
          : []),
        ...(data.purchases
          ? [
              {
                label: "Recorded purchases",
                values: totals(data.purchases),
                href: `/reports/purchases?${reportDateQuery(filters)}`,
              },
            ]
          : []),
      ]
    : [];
  const operations = data
    ? [
        {
          label: "Sales orders awaiting fulfillment",
          values: [data.sales_orders.pending],
          href: "/sales-orders?status=awaiting_fulfillment",
        },
        ...(data.purchase_orders
          ? [
              {
                label: "Pending purchase orders",
                values: [data.purchase_orders.pending],
                href: "/purchase-orders",
              },
            ]
          : []),
        ...(data.low_stock_products === undefined
          ? []
          : [
              {
                label: "Products below a warehouse threshold",
                values: [data.low_stock_products],
                href: "/reports/low-stock",
              },
            ]),
        ...(data.valuation
          ? [
              {
                label: "Estimated stock value",
                values: totals([data.valuation]),
                href: "/reports/inventory-valuation",
              },
            ]
          : []),
      ]
    : [];
  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Welcome, {name}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {role !== "warehouse_staff" && (
            <Link href="/sales-orders/new" className={reportButton}>
              New sales order
            </Link>
          )}
          {(role === "owner" || role === "manager") && (
            <Link href="/purchase-orders/new" className={reportButton}>
              New purchase order
            </Link>
          )}
        </div>
      </header>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Activity by date</h2>
        <form action="/dashboard" className="flex flex-wrap items-end gap-3">
          <ReportDateFields filters={filters} />
          <button type="submit" className={reportButton}>
            Apply dates
          </button>
        </form>
        {invalidRange ? (
          <p role="alert" className="text-sm text-destructive">
            The start date must be on or before the end date.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {reportRangeLabel(filters)}
            </p>
            <Metrics items={metrics} />
          </>
        )}
      </section>
      {data && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Current operations</h2>
          <Metrics items={operations} />
        </section>
      )}
      {data?.recent_activity && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Recent activity</h2>
          {data.recent_activity.length ? (
            <ul className="divide-y rounded-lg border bg-card px-4">
              {data.recent_activity.map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium first-letter:uppercase">
                      {event.action.replace(/[._]/g, " ")}
                    </p>
                    <p className="text-muted-foreground">{event.actor}</p>
                  </div>
                  <time
                    className="text-muted-foreground"
                    dateTime={event.created_at}
                  >
                    {purchaseDate.format(new Date(event.created_at))} UTC
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No activity recorded yet.
            </p>
          )}
        </section>
      )}
    </section>
  );
}

function Metrics({
  items,
}: {
  items: { label: string; values: (number | string)[]; href: string }[];
}) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map(({ label, values, href }) => (
        <div
          key={label}
          className="min-w-0 space-y-2 rounded-lg border bg-card p-4"
        >
          <dt className="text-sm">
            <Link href={href} className="text-primary underline">
              {label}
            </Link>
          </dt>
          {values.map((value) => (
            <dd
              key={value}
              className="text-xl font-semibold tabular-nums wrap-break-word"
            >
              {value}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}
