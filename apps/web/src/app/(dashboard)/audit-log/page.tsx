import Form from "next/form";
import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, History, LockKeyhole, Search } from "lucide-react";
import {
  AuditEntryDrawer,
  type AuditDetail,
  type AuditEntry,
} from "@/components/audit-entry-drawer";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { InventoryPagination } from "@/components/inventory/inventory-filters";
import {
  ReportDateFields,
  ReportTable,
} from "@/components/reports/report-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import { purchaseDate } from "@/lib/purchases";
import { reportDateFilters } from "@/lib/reports";

const path = "/audit-log";
const fields = [
  { name: "actor", label: "Actor", placeholder: "Name or ID" },
  {
    name: "action",
    label: "Action type",
    placeholder: "e.g. organization.updated",
  },
  { name: "entity", label: "Entity", placeholder: "Type or ID" },
] as const;

export default async function AuditLog(props: PageProps<"/audit-log">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <AuditLogContent {...props} />
    </Suspense>
  );
}

async function AuditLogContent({ searchParams }: PageProps<"/audit-log">) {
  const { role } = await currentAccount();
  if (!role) redirect("/onboarding");
  if (role !== "owner")
    return <PermissionDenied href="/dashboard" label="Back to dashboard" />;
  const search = await searchParams;
  const filters = reportDateFilters({
    start: search.start ?? "",
    end: search.end ?? "",
  });
  for (const { name } of fields) {
    const value = search[name];
    if (typeof value === "string" && value.trim())
      filters.set(name, value.trim().slice(0, 120));
  }
  const start = filters.get("start");
  const end = filters.get("end");
  const invalidRange = start && end && start > end;
  const requested = typeof search.page === "string" ? Number(search.page) : 1;
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 1_000_000
      ? requested
      : 1;
  const selected =
    typeof search.entry === "string" &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(search.entry)
      ? search.entry
      : null;
  const query = new URLSearchParams(filters);
  query.set("offset", String((page - 1) * 25));
  const [response, detail] = await Promise.all([
    invalidRange ? null : authenticatedGet(`/audit-logs?${query}`),
    selected && !invalidRange
      ? authenticatedGet(`/audit-logs/${selected}`)
      : null,
  ]);
  if (response?.status === 403 || detail?.status === 403)
    return <PermissionDenied href="/dashboard" label="Back to dashboard" />;
  if (
    (response && !response.ok) ||
    (detail && !detail.ok && detail.status !== 404)
  )
    throw new Error("Unable to load audit history.");

  const history: { items: AuditEntry[]; has_more: boolean } | null = response
    ? await response.json()
    : null;
  const entry: AuditDetail | null = detail?.ok ? await detail.json() : null;
  const pageQuery = new URLSearchParams(filters);
  if (page > 1) pageQuery.set("page", String(page));
  const closeHref = pageQuery.size ? `${path}?${pageQuery}` : path;

  return (
    <section className="audit-page space-y-7">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="transaction-eyebrow">Organization activity</p>
          <h1 className="transaction-title">Audit log</h1>
          <p className="transaction-description">
            Trace changes across your workspace, from the person to the record.
          </p>
        </div>
        <Badge variant="outline" className="audit-readonly">
          <LockKeyhole aria-hidden="true" /> Read-only history
        </Badge>
      </header>
      <Card className="audit-filter-card">
        <div className="audit-panel-heading">
          <Search size={18} aria-hidden="true" />
          <h2>Find an event</h2>
        </div>
        <Form key={filters.toString()} action={path} className="audit-filters">
          {fields.map(({ name, label, placeholder }) => (
            <div key={name} className="grid gap-2">
              <Label htmlFor={`audit-${name}`}>{label}</Label>
              <Input
                id={`audit-${name}`}
                name={name}
                placeholder={placeholder}
                maxLength={120}
                defaultValue={filters.get(name) ?? ""}
                className="min-h-11 w-full"
              />
            </div>
          ))}
          <ReportDateFields filters={filters} />
          <div className="audit-filter-actions">
            <Button
              type="submit"
              className="transaction-button transaction-primary"
            >
              Apply filters
            </Button>
            {filters.size > 0 && (
              <Link href={path} className="transaction-back">
                Clear filters
              </Link>
            )}
          </div>
        </Form>
      </Card>
      {invalidRange && (
        <p role="alert" className="audit-feedback text-sm text-destructive">
          The start date must be on or before the end date.
        </p>
      )}
      {detail?.status === 404 && (
        <p
          role="status"
          className="audit-feedback text-sm text-muted-foreground"
        >
          Audit entry not found.
        </p>
      )}
      {history && (
        <>
          <div className="audit-history-heading">
            <div className="audit-panel-heading">
              <History size={18} aria-hidden="true" />
              <h2>Event history</h2>
            </div>
            <p>All times in UTC</p>
          </div>
          <ReportTable
            label="Organization audit history"
            columns={["Time (UTC)", "Actor", "Action", "Entity", "Details"]}
            empty="No audit entries match these filters."
            rows={history.items.map((item) => ({
              id: item.id,
              cells: [
                <time
                  key="date"
                  dateTime={item.created_at}
                  className="whitespace-nowrap"
                >
                  {purchaseDate.format(new Date(item.created_at))}
                </time>,
                item.actor,
                <Badge key="action" variant="outline" className="audit-action">
                  {item.action}
                </Badge>,
                <div key="entity" className="whitespace-nowrap">
                  {item.entity_type.replaceAll("_", " ")}
                  <div className="font-mono text-xs text-muted-foreground">
                    {item.entity_id.slice(0, 8)}
                  </div>
                </div>,
                <Link
                  key="detail"
                  href={`${path}?${new URLSearchParams([...pageQuery, ["entry", item.id]])}`}
                  scroll={false}
                  className="audit-detail-link"
                  aria-label={`View details for ${item.action}`}
                >
                  View details
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>,
              ],
            }))}
          />
          <InventoryPagination
            path={path}
            filters={filters}
            page={page}
            hasMore={history.has_more}
          />
        </>
      )}
      {entry && (
        <AuditEntryDrawer key={entry.id} entry={entry} closeHref={closeHref} />
      )}
    </section>
  );
}
