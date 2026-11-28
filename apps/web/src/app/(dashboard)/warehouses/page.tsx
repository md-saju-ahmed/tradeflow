import Link from "next/link";
import { authenticatedGet, currentAccount } from "@/lib/current-account";
import type { Warehouse } from "@/lib/warehouses";

const input =
  "min-h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary";

export default async function Warehouses({
  searchParams,
}: PageProps<"/warehouses">) {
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
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Warehouses</h1>
        {(role === "owner" || role === "manager") && (
          <Link
            href="/warehouses/new"
            className="rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground"
          >
            New warehouse
          </Link>
        )}
      </header>
      <form action="/warehouses" className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium">
          Search warehouses
          <input
            className={input}
            name="q"
            defaultValue={q}
            maxLength={120}
            placeholder="Name or code"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Status
          <select
            aria-label="Status"
            className={input}
            name="status"
            defaultValue={status}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All statuses</option>
          </select>
        </label>
        <button
          type="submit"
          className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Apply filters
        </button>
        {(q || status !== "active") && (
          <Link
            href="/warehouses"
            className="self-center text-sm text-primary underline"
          >
            Clear filters
          </Link>
        )}
      </form>
      {items.length ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {["Name", "Code", "Address", "Status"].map((label) => (
                  <th key={label} scope="col" className="px-4 py-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((warehouse) => (
                <tr key={warehouse.id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    <Link
                      href={"/warehouses/" + warehouse.id}
                      className="text-primary underline"
                    >
                      {warehouse.name}
                    </Link>
                  </th>
                  <td className="px-4 py-3">{warehouse.code}</td>
                  <td className="px-4 py-3">{warehouse.address || "—"}</td>
                  <td className="px-4 py-3 capitalize">{warehouse.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No warehouses match these filters.</p>
      )}
      {(page > 1 || has_more) && (
        <nav aria-label="Pagination" className="flex gap-4 text-sm">
          {page > 1 && (
            <Link
              className="text-primary underline"
              href={`/warehouses?${filters}&page=${page - 1}`}
            >
              Previous page
            </Link>
          )}
          <span>Page {page}</span>
          {has_more && (
            <Link
              className="text-primary underline"
              href={`/warehouses?${filters}&page=${page + 1}`}
            >
              Next page
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
