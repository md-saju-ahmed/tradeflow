import Form from "next/form";
import { Suspense } from "react";
import { DashboardLoading } from "@/components/shared/page-skeleton";
import Link from "next/link";
import { redirect } from "next/navigation";
import localFont from "next/font/local";
import {
  Activity,
  Boxes,
  CalendarDays,
  ClipboardList,
  Clock3,
  PackageCheck,
  Plus,
  Receipt,
  ShoppingBag,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import "./dashboard.css";
import { ReportDateFields } from "@/components/reports/report-view";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { purchaseAmount, purchaseDate } from "@/lib/purchases";
import {
  reportDateFilters,
  reportDateQuery,
  reportRangeLabel,
  type CurrencyTotal,
} from "@/lib/reports";

const generalSans = localFont({
  src: [
    { path: "../../../../public/fonts/general-sans-400.woff2", weight: "400" },
    { path: "../../../../public/fonts/general-sans-500.woff2", weight: "500" },
    { path: "../../../../public/fonts/general-sans-600.woff2", weight: "600" },
  ],
  display: "swap",
});

type Metric = {
  label: string;
  values: (number | string)[];
  href: string;
  icon: LucideIcon;
};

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

export default async function Dashboard(props: PageProps<"/dashboard">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<DashboardLoading />}>
      <DashboardContent {...props} />
    </Suspense>
  );
}

async function DashboardContent({ searchParams }: PageProps<"/dashboard">) {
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
          icon: ShoppingBag,
          values: [data.sales_orders.count],
          href: "/sales-orders",
        },
        ...(data.purchase_orders
          ? [
              {
                label: "Purchase orders created",
                icon: ClipboardList,
                values: [data.purchase_orders.count],
                href: "/purchase-orders",
              },
            ]
          : []),
        ...(data.sales
          ? [
              {
                label: "Recorded sales",
                icon: Receipt,
                values: totals(data.sales),
                href: `/reports/sales?${reportDateQuery(filters)}`,
              },
            ]
          : []),
        ...(data.purchases
          ? [
              {
                label: "Recorded purchases",
                icon: Wallet,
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
          icon: PackageCheck,
          values: [data.sales_orders.pending],
          href: "/sales-orders?status=awaiting_fulfillment",
        },
        ...(data.purchase_orders
          ? [
              {
                label: "Pending purchase orders",
                icon: Clock3,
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
                icon: Boxes,
                values: [data.low_stock_products],
                href: "/reports/low-stock",
              },
            ]),
        ...(data.valuation
          ? [
              {
                label: "Estimated stock value",
                icon: Wallet,
                values: totals([data.valuation]),
                href: "/reports/inventory-valuation",
              },
            ]
          : []),
      ]
    : [];
  const emptyPeriod =
    data &&
    data.sales_orders.count === 0 &&
    (!data.purchase_orders || data.purchase_orders.count === 0);
  return (
    <section
      className={`dashboard-overview ${generalSans.className}`}
      aria-labelledby="dashboard-title"
    >
      <header className="overview-heading">
        <div>
          <p className="overview-eyebrow">Your connected workspace</p>
          <h1 id="dashboard-title">Dashboard</h1>
          <p className="overview-welcome">
            Welcome, {name}. Here&apos;s your operation at a glance.
          </p>
        </div>
        <div className="overview-actions">
          {role !== "warehouse_staff" && (
            <Link href="/sales-orders/new" className="overview-button">
              <Plus size={16} aria-hidden="true" />
              New sales order
            </Link>
          )}
          {(role === "owner" || role === "manager") && (
            <Link
              href="/purchase-orders/new"
              className="overview-button overview-button-secondary"
            >
              <ClipboardList size={16} aria-hidden="true" />
              New purchase order
            </Link>
          )}
        </div>
      </header>
      <section className="overview-period" aria-labelledby="period-title">
        <div className="overview-section-heading">
          <div>
            <h2 id="period-title">
              <CalendarDays size={19} aria-hidden="true" />
              Activity by date
            </h2>
            <p>Choose a period to review orders and recorded totals.</p>
          </div>
        </div>
        <Form action="/dashboard" className="overview-date-form">
          <ReportDateFields filters={filters} />
          <button type="submit" className="overview-button">
            Apply dates
          </button>
          <Link href="/dashboard?start=&end=" className="overview-text-link">
            All dates
          </Link>
        </Form>
        {invalidRange ? (
          <p role="alert" className="overview-error">
            The start date must be on or before the end date.
          </p>
        ) : (
          <p className="overview-range">{reportRangeLabel(filters)}</p>
        )}
      </section>
      {!invalidRange && (
        <section aria-label="Activity totals">
          <Metrics items={metrics} />
          {emptyPeriod && (
            <p className="overview-empty-period">
              No orders created in this period. Current operations are shown
              below.
            </p>
          )}
        </section>
      )}
      {data && (
        <div
          className={`overview-detail-grid ${data.recent_activity ? "overview-with-activity" : ""}`}
        >
          <section
            className="overview-panel"
            aria-labelledby="operations-title"
          >
            <div className="overview-section-heading">
              <div>
                <p className="overview-eyebrow">Keep things moving</p>
                <h2 id="operations-title">Current operations</h2>
                <p>Current balances and open work, across all dates.</p>
              </div>
            </div>
            <Metrics items={operations} compact />
          </section>
          {data.recent_activity && (
            <section
              className="overview-panel"
              aria-labelledby="activity-title"
            >
              <div className="overview-section-heading">
                <div>
                  <p className="overview-eyebrow">The latest changes</p>
                  <h2 id="activity-title">Recent activity</h2>
                </div>
              </div>
              {data.recent_activity.length ? (
                <ol className="overview-timeline">
                  {data.recent_activity.map((event) => (
                    <li key={event.id}>
                      <span className="overview-event-icon">
                        <Activity size={16} aria-hidden="true" />
                      </span>
                      <div>
                        <p className="overview-event-title">
                          {event.action.replace(/[._]/g, " ")}
                        </p>
                        <p className="overview-event-actor">{event.actor}</p>
                        <time dateTime={event.created_at}>
                          {purchaseDate.format(new Date(event.created_at))} UTC
                        </time>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="overview-empty">
                  <Activity size={26} aria-hidden="true" />
                  <p>No activity recorded yet.</p>
                  <span>Changes made by your team will appear here.</span>
                </div>
              )}
              {role === "owner" && (
                <Link
                  href="/audit-log"
                  className="overview-text-link overview-audit-link"
                >
                  View audit log
                </Link>
              )}
            </section>
          )}
        </div>
      )}
    </section>
  );
}

function Metrics({
  items,
  compact = false,
}: {
  items: Metric[];
  compact?: boolean;
}) {
  return (
    <dl className={compact ? "overview-operations" : "overview-metrics"}>
      {items.map(({ label, values, href, icon: Icon }) => (
        <div key={label} className="overview-metric">
          <dt>
            <span className="overview-metric-icon">
              <Icon size={18} aria-hidden="true" />
            </span>
            <Link href={href}>{label}</Link>
          </dt>
          {values.map((value, index) => (
            <dd key={index}>{value}</dd>
          ))}
        </div>
      ))}
    </dl>
  );
}
