import Link from "next/link";
import { redirect } from "next/navigation";
import { InventoryPagination } from "@/components/inventory-filters";
import { MarkNotificationsRead } from "@/components/notification-controls";
import { authenticatedGet } from "@/lib/current-account";
import {
  notificationKinds,
  notificationLink,
  type Inbox,
} from "@/lib/notifications";
import { purchaseDate } from "@/lib/purchases";

export default async function Notifications({
  searchParams,
}: PageProps<"/notifications">) {
  const search = await searchParams;
  const kind =
    typeof search.kind === "string" &&
    Object.hasOwn(notificationKinds, search.kind)
      ? search.kind
      : "";
  const requested = typeof search.page === "string" ? Number(search.page) : 1;
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 1_000_000
      ? requested
      : 1;
  const filters = new URLSearchParams();
  if (kind) filters.set("kind", kind);
  const query = new URLSearchParams(filters);
  query.set("offset", String((page - 1) * 25));
  const response = await authenticatedGet(`/notifications?${query}`);
  if (response.status === 403) redirect("/onboarding");
  if (!response.ok) throw new Error("Unable to load notifications.");
  const inbox: Inbox = await response.json();
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            {inbox.unread_count} unread
          </p>
        </div>
        {inbox.unread_count > 0 && <MarkNotificationsRead />}
      </header>
      <form action="/notifications" className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Type
          <select
            name="kind"
            defaultValue={kind}
            className="min-h-11 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All notifications</option>
            {Object.entries(notificationKinds).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Apply filter
        </button>
      </form>
      {inbox.items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {kind
            ? "No notifications match this filter."
            : "No notifications yet."}
        </p>
      )}
      {(
        [
          ["Unread", false],
          ["Read", true],
        ] as const
      ).map(([label, read]) => {
        const notices = inbox.items.filter(
          (notice) => Boolean(notice.read_at) === read,
        );
        if (!notices.length) return null;
        return (
          <section key={label} className="space-y-2">
            <h2 className="text-xl font-semibold">{label}</h2>
            <ul className="divide-y rounded-lg border bg-card px-4">
              {notices.map((notice) => {
                const href = notificationLink(notice);
                return (
                  <li
                    key={notice.id}
                    className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3"
                  >
                    <div className="min-w-0 space-y-1 break-words">
                      <h3 className="font-medium">
                        {href ? (
                          <Link href={href} className="text-primary underline">
                            {notice.title}
                          </Link>
                        ) : (
                          notice.title
                        )}
                      </h3>
                      <p className="text-sm">{notice.message}</p>
                      <time
                        dateTime={notice.created_at}
                        className="text-sm text-muted-foreground"
                      >
                        {purchaseDate.format(new Date(notice.created_at))} UTC
                      </time>
                    </div>
                    {!read && <MarkNotificationsRead id={notice.id} />}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <InventoryPagination
        path="/notifications"
        filters={filters}
        page={page}
        hasMore={inbox.has_more}
      />
    </section>
  );
}
