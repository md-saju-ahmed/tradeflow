import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AuditEntryDrawer,
  type AuditDetail,
  type AuditEntry,
} from "@/components/audit-entry-drawer";
import { CatalogDenied } from "@/components/catalog-denied";
import { InventoryPagination } from "@/components/inventory-filters";
import {
  reportButton,
  ReportDateFields,
  reportField,
  ReportTable,
} from "@/components/report-view";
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

export default async function AuditLog({
  searchParams,
}: PageProps<"/audit-log">) {
  const { role } = await currentAccount();
  if (!role) redirect("/onboarding");
  if (role !== "owner")
    return <CatalogDenied href="/dashboard" label="Back to dashboard" />;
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
    return <CatalogDenied href="/dashboard" label="Back to dashboard" />;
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
    <section className="space-y-5">
      <h1 className="text-3xl font-semibold">Audit log</h1>
      <form action={path} className="flex flex-wrap items-end gap-3">
        {fields.map(({ name, label, placeholder }) => (
          <label key={name} className="grid gap-1 text-sm">
            {label}
            <input
              name={name}
              placeholder={placeholder}
              maxLength={120}
              defaultValue={filters.get(name) ?? ""}
              className={reportField}
            />
          </label>
        ))}
        <ReportDateFields filters={filters} />
        <button type="submit" className={reportButton}>
          Apply filters
        </button>
        {filters.size > 0 && (
          <Link
            href={path}
            className="self-center text-sm text-primary underline"
          >
            Clear filters
          </Link>
        )}
      </form>
      {invalidRange && (
        <p role="alert" className="text-sm text-destructive">
          The start date must be on or before the end date.
        </p>
      )}
      {detail?.status === 404 && (
        <p className="text-sm text-muted-foreground">Audit entry not found.</p>
      )}
      {history && (
        <>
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
                item.action,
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
                  className="whitespace-nowrap text-primary underline"
                  aria-label={`View details for ${item.action}`}
                >
                  View details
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
