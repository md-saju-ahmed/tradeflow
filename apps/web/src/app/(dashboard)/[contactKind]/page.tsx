import Link from "next/link";
import { ContactDenied } from "@/components/contact-denied";
import { contactKind } from "@/lib/contact-server";
import { contactKinds, type ContactSummary } from "@/lib/contacts";
import { authenticatedGet } from "@/lib/current-account";

const input =
  "min-h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary";

export default async function Contacts({
  params,
  searchParams,
}: PageProps<"/[contactKind]">) {
  const kind = contactKind((await params).contactKind);
  const search = await searchParams;
  const q = typeof search.q === "string" ? search.q.slice(0, 120) : "";
  const status =
    search.status === "all" || search.status === "archived"
      ? search.status
      : "active";
  const requested = typeof search.page === "string" ? Number(search.page) : 1;
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 1_000_000
      ? requested
      : 1;
  const filters = new URLSearchParams({ q, status });
  const path = "/" + kind;
  const response = await authenticatedGet(
    `${path}?${filters}&offset=${(page - 1) * 25}`,
  );
  if (response.status === 403) return <ContactDenied />;
  if (!response.ok) throw new Error("Unable to load contacts.");
  const { items, has_more }: { items: ContactSummary[]; has_more: boolean } =
    await response.json();
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">{contactKinds[kind].title}</h1>
        <Link
          href={path + "/new"}
          className="rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground"
        >
          New {contactKinds[kind].singular}
        </Link>
      </header>
      <form action={path} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium">
          Search {kind}
          <input className={input} name="q" defaultValue={q} maxLength={120} />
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
            <option value="archived">Archived</option>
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
            href={path}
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
                {["Name", "Contact person", "Email", "Phone", "Status"].map(
                  (label) => (
                    <th key={label} scope="col" className="px-4 py-3">
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((contact) => (
                <tr key={contact.id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    <Link
                      href={path + "/" + contact.id}
                      className="text-primary underline"
                    >
                      {contact.name}
                    </Link>
                  </th>
                  <td className="px-4 py-3">{contact.contact_person || "—"}</td>
                  <td className="px-4 py-3">{contact.email || "—"}</td>
                  <td className="px-4 py-3">{contact.phone || "—"}</td>
                  <td className="px-4 py-3 capitalize">{contact.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No {kind} match these filters.</p>
      )}
      {(page > 1 || has_more) && (
        <nav aria-label="Pagination" className="flex gap-4 text-sm">
          {page > 1 && (
            <Link
              className="text-primary underline"
              href={`${path}?${filters}&page=${page - 1}`}
            >
              Previous page
            </Link>
          )}
          <span>Page {page}</span>
          {has_more && (
            <Link
              className="text-primary underline"
              href={`${path}?${filters}&page=${page + 1}`}
            >
              Next page
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
