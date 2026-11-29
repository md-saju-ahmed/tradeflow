import Form from "next/form";
import { Suspense } from "react";
import { DetailLoading } from "@/components/shared/page-skeleton";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { notFound } from "next/navigation";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { InventoryPagination } from "@/components/inventory/inventory-filters";
import { ReportExport } from "@/components/reports/report-export";
import {
  ReportDateFields,
  reportField,
  ReportTable,
} from "@/components/reports/report-view";
import { StockThresholdForm } from "@/components/inventory/stock-threshold-form";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { quantity } from "@/lib/inventory";
import { purchaseAmount, purchaseDate, purchaseNumber } from "@/lib/purchases";
import {
  reportDateFilters,
  reportDateQuery,
  reportNames,
  reportRangeLabel,
  type CurrencyTotal,
  type ReportKind,
} from "@/lib/reports";
import { stockOptions } from "@/lib/stock-options";
import { invoiceNumber } from "@/lib/invoices";

type FinancialReport = {
  totals: (CurrencyTotal & { count: number })[];
  trend: (CurrencyTotal & { day: string })[];
  trend_limited: boolean;
  items: (CurrencyTotal & {
    id: string;
    source_id: string;
    number: number;
    contact: string;
    occurred_at: string;
  })[];
};

function FinancialResults({
  data,
  sales,
}: {
  data: FinancialReport;
  sales: boolean;
}) {
  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2">
        {data.totals.map(({ currency, total, count }) => (
          <div key={currency} className="report-metric transaction-panel">
            <dt className="text-sm text-muted-foreground">
              {count}{" "}
              {sales
                ? count === 1
                  ? "issued invoice"
                  : "issued invoices"
                : count === 1
                  ? "accepted receipt"
                  : "accepted receipts"}
            </dt>
            <dd className="text-lg font-medium tabular-nums wrap-break-word">
              {purchaseAmount(total, currency)}
            </dd>
          </div>
        ))}
      </dl>
      {data.trend.length > 0 && (
        <section className="report-trend transaction-panel space-y-5">
          <h2 className="font-semibold">
            Daily {sales ? "sales" : "purchases"}
          </h2>
          {data.trend_limited && (
            <p className="text-sm text-muted-foreground">
              Latest 31 days with activity.
            </p>
          )}
          {data.totals.map(({ currency }) => {
            const entries = data.trend.filter(
              (item) => item.currency === currency,
            );
            const maximum = Math.max(
              0,
              ...entries.map((item) => Number(item.total)),
            );
            return (
              entries.length > 0 && (
                <ul key={currency} className="space-y-2">
                  {entries.map((item) => (
                    <li
                      key={item.day}
                      className="grid grid-cols-[auto_1fr] items-center gap-x-3 text-sm sm:grid-cols-[7rem_minmax(0,1fr)_auto]"
                    >
                      <time
                        dateTime={item.day}
                        className="text-muted-foreground"
                      >
                        {item.day}
                      </time>
                      <div aria-hidden="true" className="h-2 rounded bg-muted">
                        <div
                          className="h-full rounded bg-[#176b54]"
                          style={{
                            width: maximum
                              ? `${(Number(item.total) / maximum) * 100}%`
                              : "0%",
                          }}
                        />
                      </div>
                      <span className="col-span-2 justify-self-end text-right tabular-nums sm:col-span-1">
                        {purchaseAmount(item.total, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              )
            );
          })}
        </section>
      )}
      <ReportTable
        label={sales ? "Recorded sales" : "Accepted purchase receipts"}
        columns={[
          sales ? "Invoice" : "Purchase order",
          sales ? "Customer" : "Supplier",
          sales ? "Issued (UTC)" : "Received (UTC)",
          "Total",
        ]}
        empty={
          sales
            ? "No invoices were issued in this range."
            : "No receipts were recorded in this range."
        }
        rows={data.items.map((item) => ({
          id: item.id,
          cells: [
            <Link
              key="document"
              href={`/${sales ? "invoices" : "purchase-orders"}/${item.source_id}`}
              className="transaction-link"
            >
              {sales ? invoiceNumber(item.number) : purchaseNumber(item.number)}
            </Link>,
            item.contact,
            <time key="date" dateTime={item.occurred_at}>
              {purchaseDate.format(new Date(item.occurred_at))}
            </time>,
            purchaseAmount(item.total, item.currency),
          ],
        }))}
      />
    </>
  );
}

type ValuationReport = {
  currency: string;
  total: string;
  items: {
    warehouse_id: string;
    warehouse: string;
    warehouse_code: string;
    category_id: string | null;
    category: string | null;
    value: string;
  }[];
};

function ValuationResults({ data }: { data: ValuationReport }) {
  return (
    <>
      <div className="report-metric transaction-panel space-y-2">
        <h2 className="text-sm text-muted-foreground">Estimated stock value</h2>
        <p className="text-lg font-medium tabular-nums">
          {purchaseAmount(data.total, data.currency)}
        </p>
        <p className="text-sm text-muted-foreground">
          On-hand quantity × current product cost
        </p>
      </div>
      <ReportTable
        label="Estimated value by warehouse and category"
        columns={["Warehouse", "Category", "Estimated value"]}
        empty="No on-hand stock matches these filters."
        rows={data.items.map((item) => ({
          id: item.warehouse_id + item.category_id,
          cells: [
            <Link
              key="warehouse"
              href={`/warehouses/${item.warehouse_id}`}
              className="transaction-link"
            >
              {item.warehouse} ({item.warehouse_code})
            </Link>,
            item.category ?? "Uncategorized",
            purchaseAmount(item.value, data.currency),
          ],
        }))}
      />
    </>
  );
}

type ThresholdRow = {
  warehouse_id: string;
  warehouse: string;
  warehouse_code: string;
  product_id: string;
  product: string;
  sku: string;
  unit: string;
  available: string;
  threshold: string;
  low_stock: boolean;
};

type ReportData = (
  FinancialReport | ValuationReport | { items: ThresholdRow[] }
) & { has_more: boolean };

export default async function Report(props: PageProps<"/reports/[report]">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<DetailLoading />}>
      <ReportContent {...props} />
    </Suspense>
  );
}

async function ReportContent({
  params,
  searchParams,
}: PageProps<"/reports/[report]">) {
  const { report } = await params;
  if (!Object.hasOwn(reportNames, report)) notFound();
  const kind = report as ReportKind;
  const search = await searchParams;
  const financial = kind === "sales" || kind === "purchases";
  const lowStock = kind === "low-stock";
  const filters = financial ? reportDateFilters(search) : new URLSearchParams();
  const start = filters.get("start");
  const end = filters.get("end");
  const invalidRange = start && end && start > end;
  const fields = lowStock
    ? ["warehouse", "product"]
    : ["warehouse", "category"];
  if (!financial) {
    for (const field of fields) {
      const value = search[field];
      if (typeof value === "string" && value.trim())
        filters.set(field, value.trim().slice(0, 120));
    }
    if (lowStock && search.configured === "true")
      filters.set("configured", "true");
  }
  const requested = typeof search.page === "string" ? Number(search.page) : 1;
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 1_000_000
      ? requested
      : 1;
  const path = `/reports/${kind}`;
  const exportQuery = new URLSearchParams(filters);
  exportQuery.set("kind", kind);
  const query = new URLSearchParams(filters);
  query.set("offset", String((page - 1) * 25));
  const { role } = await currentAccount();
  const manage = role === "owner" || role === "manager";
  if (!manage && !(role === "warehouse_staff" && lowStock))
    return <PermissionDenied href="/dashboard" label="Back to dashboard" />;
  const [response, options] = await Promise.all([
    financial && invalidRange ? null : authenticatedGet(`${path}?${query}`),
    lowStock && manage ? stockOptions() : null,
  ]);
  if (response?.status === 403)
    return <PermissionDenied href="/dashboard" label="Back to dashboard" />;
  if (response && !response.ok) throw new Error("Unable to load the report.");
  const data: ReportData | null = response ? await response.json() : null;

  return (
    <section className="transaction-page space-y-7">
      <Link
        href={manage ? "/reports" : "/dashboard"}
        className="transaction-back"
      >
        {manage ? "Back to reports" : "Back to dashboard"}
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="transaction-eyebrow">Operational insights</p>
          <h1 className="transaction-title">{reportNames[kind]}</h1>
          <p className="transaction-description">
            {financial
              ? "Review recorded activity and totals for your selected period."
              : lowStock
                ? "Find products below their warehouse stock thresholds."
                : "Review estimated stock value by warehouse and category."}
          </p>
        </div>
        {lowStock && manage && (
          <Link
            href="/purchase-orders/new"
            className="transaction-button transaction-primary"
          >
            New purchase order
          </Link>
        )}
      </header>
      <Form
        key={filters.toString()}
        action={path}
        className="transaction-filters report-filters"
      >
        {financial ? (
          <ReportDateFields filters={filters} />
        ) : (
          fields.map((field) => (
            <label key={field} className="grid gap-1 text-sm capitalize">
              {field}
              <Input
                name={field}
                maxLength={120}
                defaultValue={filters.get(field) ?? ""}
                className={reportField}
              />
            </label>
          ))
        )}
        {lowStock && manage && (
          <label className="grid gap-1 text-sm">
            Show
            <CatalogSelect
              name="configured"
              label="Show"
              defaultValue={filters.get("configured") ?? ""}
              options={[
                { value: "", label: "Below threshold" },
                { value: "true", label: "All configured thresholds" },
              ]}
            />
          </label>
        )}
        <Button className="transaction-button" type="submit">
          Apply filters
        </Button>
        <Button
          variant="ghost"
          className="transaction-button"
          render={<Link href={financial ? `${path}?start=&end=` : path} />}
          nativeButton={false}
          role="link"
        >
          {financial ? "All dates" : "Clear filters"}
        </Button>
      </Form>
      {financial && (
        <p className="text-sm text-muted-foreground">
          {reportRangeLabel(filters)}
        </p>
      )}
      {financial && invalidRange && (
        <p role="alert" className="text-sm text-destructive">
          The start date must be on or before the end date.
        </p>
      )}
      {data && (
        <>
          <ReportExport
            key={exportQuery.toString()}
            query={exportQuery.toString()}
          />
          {"totals" in data ? (
            <FinancialResults data={data} sales={kind === "sales"} />
          ) : "currency" in data ? (
            <ValuationResults data={data} />
          ) : (
            <ReportTable
              label="Stock thresholds"
              columns={[
                "Product",
                "Warehouse",
                "Available",
                "Threshold",
                "Status",
              ]}
              empty="No products match this threshold view."
              rows={data.items.map((item) => ({
                id: item.product_id + item.warehouse_id,
                cells: [
                  <Link
                    key="product"
                    href={`/products/${item.product_id}`}
                    className="transaction-link"
                  >
                    {item.product} ({item.sku})
                  </Link>,
                  `${item.warehouse} (${item.warehouse_code})`,
                  `${quantity(item.available)} ${item.unit}`,
                  `${quantity(item.threshold)} ${item.unit}`,
                  <Badge
                    key="status"
                    variant="outline"
                    className={
                      item.low_stock ? "report-low-stock" : "report-stock-ok"
                    }
                  >
                    {item.low_stock ? "Low stock" : "At or above threshold"}
                  </Badge>,
                ],
              }))}
            />
          )}
          <InventoryPagination
            path={path}
            filters={financial ? reportDateQuery(filters) : filters}
            page={page}
            hasMore={data.has_more}
          />
        </>
      )}
      {options && <StockThresholdForm {...options} />}
    </section>
  );
}
