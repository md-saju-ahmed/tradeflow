import Form from "next/form";
import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import Link from "next/link";
import { Plus, Warehouse as WarehouseIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import type { Warehouse } from "@/lib/warehouses";

export default async function Warehouses(props: PageProps<"/warehouses">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <WarehousesContent {...props} />
    </Suspense>
  );
}

async function WarehousesContent({ searchParams }: PageProps<"/warehouses">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 120) : "";
  const status =
    params.status === "inactive" || params.status === "all"
      ? params.status
      : "active";
  const requested = typeof params.page === "string" ? Number(params.page) : 1;
  const page =
    Number.isSafeInteger(requested) && requested >= 1 && requested <= 1_000_000
      ? requested
      : 1;
  const filters = new URLSearchParams({ q, status });
  const [response, { role }] = await Promise.all([
    authenticatedGet(`/warehouses?${filters}&offset=${(page - 1) * 25}`),
    currentAccount(),
  ]);
  if (!response.ok) throw new Error("Unable to load warehouses.");
  const { items, has_more }: { items: Warehouse[]; has_more: boolean } =
    await response.json();
  const canManage = role === "owner" || role === "manager";
  const filtered = q || status !== "active" || page > 1;
  return (
    <section className="space-y-7" aria-labelledby="warehouse-title">
      <header className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="warehouse-eyebrow">Your storage network</p>
          <h1 id="warehouse-title">Warehouses</h1>
          <p className="warehouse-description">
            Keep track of the places your inventory calls home.
          </p>
        </div>
        {canManage && (
          <Button
            className="warehouse-button"
            render={<Link href="/warehouses/new" />}
            nativeButton={false}
            role="link"
          >
            <Plus aria-hidden="true" />
            New warehouse
          </Button>
        )}
      </header>
      <div className="warehouse-panel">
        <Form
          key={filters.toString()}
          action="/warehouses"
          className="warehouse-filters"
          aria-label="Warehouse filters"
        >
          <label className="warehouse-search">
            Search warehouses
            <Input
              name="q"
              defaultValue={q}
              maxLength={120}
              placeholder="Name or code"
              className="min-h-11 bg-white"
            />
          </label>
          <label>
            Status
            <CatalogSelect
              name="status"
              label="Status"
              defaultValue={status}
              options={[
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
                { value: "all", label: "All statuses" },
              ]}
            />
          </label>
          <Button type="submit" className="warehouse-button">
            Apply filters
          </Button>
          {(q || status !== "active") && (
            <Link
              href="/warehouses"
              className="inline-flex min-h-11 items-center text-sm font-medium"
            >
              Clear filters
            </Link>
          )}
        </Form>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
          <h2 className="text-lg font-medium">Warehouse directory</h2>
          <p className="text-sm text-muted-foreground">
            {items.length} {items.length === 1 ? "warehouse" : "warehouses"} on
            this page
          </p>
        </div>
        {items.length ? (
          <div
            className="overflow-x-auto"
            role="region"
            aria-label="Warehouse list"
            tabIndex={0}
          >
            <table className="warehouse-table">
              <caption className="sr-only">
                Warehouses matching the selected filters
              </caption>
              <thead>
                <tr>
                  {["Name", "Code", "Address", "Status"].map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((warehouse) => (
                  <tr key={warehouse.id}>
                    <th scope="row">
                      <Link href={"/warehouses/" + warehouse.id}>
                        {warehouse.name}
                      </Link>
                    </th>
                    <td className="font-mono text-xs">{warehouse.code}</td>
                    <td className="text-muted-foreground">
                      {warehouse.address || "Not set"}
                    </td>
                    <td>
                      <Badge
                        className={`warehouse-status warehouse-status-${warehouse.status}`}
                      >
                        {warehouse.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid justify-items-center gap-3 border-y px-6 py-12 text-center">
            <span className="rounded-2xl bg-[#eaf4ee] p-4 text-[#176b54]">
              <WarehouseIcon size={28} aria-hidden="true" />
            </span>
            <h3 className="text-lg font-medium">
              {filtered
                ? "No warehouses match these filters."
                : "No active warehouses yet."}
            </h3>
            <p className="max-w-sm text-sm text-muted-foreground">
              {filtered
                ? "Try another name, code, or status."
                : "Add your first location to start organizing your inventory."}
            </p>
            {filtered ? (
              <Button
                variant="outline"
                className="warehouse-button"
                render={<Link href="/warehouses" />}
                nativeButton={false}
                role="link"
              >
                Clear filters
              </Button>
            ) : (
              canManage && (
                <Button
                  className="warehouse-button"
                  render={<Link href="/warehouses/new" />}
                  nativeButton={false}
                  role="link"
                >
                  New warehouse
                </Button>
              )
            )}
          </div>
        )}
        <footer className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 text-sm text-muted-foreground">
          <p>25 warehouses per page</p>
          <nav
            aria-label="Pagination"
            className="flex flex-wrap items-center gap-3"
          >
            {page > 1 && (
              <Button
                variant="outline"
                className="warehouse-button"
                render={
                  <Link href={`/warehouses?${filters}&page=${page - 1}`} />
                }
                nativeButton={false}
                role="link"
              >
                Previous page
              </Button>
            )}
            <span aria-current="page">Page {page}</span>
            {has_more && (
              <Button
                variant="outline"
                className="warehouse-button"
                render={
                  <Link href={`/warehouses?${filters}&page=${page + 1}`} />
                }
                nativeButton={false}
                role="link"
              >
                Next page
              </Button>
            )}
          </nav>
        </footer>
      </div>
    </section>
  );
}
