import Form from "next/form";
import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import Link from "next/link";
import { Plus, ContactRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { contactKind } from "@/lib/contact-server";
import { contactKinds, type ContactSummary } from "@/lib/contacts";
import { authenticatedGet } from "@/lib/current-account";

export default async function Contacts(props: PageProps<"/[contactKind]">) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <ContactsContent {...props} />
    </Suspense>
  );
}

async function ContactsContent({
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
  if (response.status === 403)
    return (
      <PermissionDenied description="Your role does not have access to these contacts." />
    );
  if (!response.ok) throw new Error("Unable to load contacts.");
  const { items, has_more }: { items: ContactSummary[]; has_more: boolean } =
    await response.json();
  return (
    <section className="contact-page transaction-page space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="transaction-eyebrow">
            {kind === "customers"
              ? "Customer relationships"
              : "Your supply network"}
          </p>
          <h1 className="transaction-title">{contactKinds[kind].title}</h1>
          <p className="transaction-description">
            {kind === "customers"
              ? "Keep customer details close, from the first order to the next."
              : "Keep supplier details organized for your next purchase."}
          </p>
        </div>
        <Button
          className="transaction-button"
          render={<Link href={path + "/new"} />}
          nativeButton={false}
          role="link"
        >
          <Plus aria-hidden="true" />
          New {contactKinds[kind].singular}
        </Button>
      </header>
      <div className="contact-directory">
        <Form
          key={filters.toString()}
          action={path}
          className="transaction-filters contact-filters"
        >
          <label className="grid gap-1 text-sm font-medium">
            Search {kind}
            <Input
              className="min-h-11 w-full bg-white"
              placeholder="Business, person, email, or phone"
              name="q"
              defaultValue={q}
              maxLength={120}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Status
            <CatalogSelect
              name="status"
              label="Status"
              defaultValue={status}
              options={[
                { value: "active", label: "Active" },
                { value: "archived", label: "Archived" },
                { value: "all", label: "All statuses" },
              ]}
            />
          </label>
          <Button type="submit" className="transaction-button">
            Apply filters
          </Button>
          {(q || status !== "active") && (
            <Link href={path} className="transaction-back">
              Clear filters
            </Link>
          )}
        </Form>
        <div className="contact-list-heading">
          <h2>{contactKinds[kind].title} directory</h2>
          <p>
            {items.length}{" "}
            {items.length === 1 ? contactKinds[kind].singular : kind} on this
            page
          </p>
        </div>
        {items.length ? (
          <div
            className="transaction-table-scroll contact-table-scroll"
            role="region"
            aria-label={contactKinds[kind].title + " list"}
            tabIndex={0}
          >
            <table className="transaction-table">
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
                        className="transaction-link"
                      >
                        {contact.name}
                      </Link>
                    </th>
                    <td className="px-4 py-3">
                      {contact.contact_person || "—"}
                    </td>
                    <td className="px-4 py-3">{contact.email || "—"}</td>
                    <td className="px-4 py-3">{contact.phone || "—"}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant="outline"
                        className={`transaction-status contact-status-${contact.status}`}
                      >
                        {contact.status === "active" ? "Active" : "Archived"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="transaction-empty contact-empty">
            <span className="contact-empty-icon">
              <ContactRound size={28} aria-hidden="true" />
            </span>
            <h2>
              {q || status !== "active" || page > 1
                ? `No ${kind} match these filters.`
                : `No active ${kind} yet.`}
            </h2>
            <p>
              {q || status !== "active" || page > 1
                ? "Try another search or status."
                : `Add a ${contactKinds[kind].singular} to keep their contact details in one place.`}
            </p>
            <Button
              variant="outline"
              className="transaction-button"
              render={
                <Link
                  href={
                    q || status !== "active" || page > 1 ? path : path + "/new"
                  }
                />
              }
              nativeButton={false}
              role="link"
            >
              {q || status !== "active" || page > 1
                ? "Clear filters"
                : "New " + contactKinds[kind].singular}
            </Button>
          </div>
        )}
        <footer className="contact-list-footer">
          <p>25 contacts per page</p>
          {(page > 1 || has_more) && (
            <nav aria-label="Pagination" className="transaction-pagination">
              {page > 1 && (
                <Button
                  variant="outline"
                  className="transaction-button"
                  render={<Link href={`${path}?${filters}&page=${page - 1}`} />}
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
                  render={<Link href={`${path}?${filters}&page=${page + 1}`} />}
                  nativeButton={false}
                  role="link"
                >
                  Next page
                </Button>
              )}
            </nav>
          )}
        </footer>
      </div>
    </section>
  );
}
