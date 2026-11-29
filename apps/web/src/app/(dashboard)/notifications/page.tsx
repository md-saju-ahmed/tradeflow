import Form from "next/form";
import { Suspense } from "react";
import { ListLoading } from "@/components/shared/page-skeleton";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell, PackageSearch, ShoppingBag, Truck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CatalogSelect } from "@/components/shared/catalog-select";
import "./notifications.css";
import { MarkNotificationsRead } from "@/components/notifications/notification-controls";
import { authenticatedGet } from "@/lib/current-account";
import {
  notificationKinds,
  notificationLink,
  type Inbox,
} from "@/lib/notifications";
import { purchaseDate } from "@/lib/purchases";

export default async function Notifications(
  props: PageProps<"/notifications">,
) {
  const search = await props.searchParams;
  return (
    <Suspense key={JSON.stringify(search)} fallback={<ListLoading />}>
      <NotificationsContent {...props} />
    </Suspense>
  );
}

async function NotificationsContent({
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
  const icons = {
    low_stock: PackageSearch,
    purchase: Truck,
    sale: ShoppingBag,
    team: Users,
  };
  const pageLink = (number: number) => {
    const query = new URLSearchParams(filters);
    query.set("page", String(number));
    return `/notifications?${query}`;
  };
  return (
    <section
      className="notifications-page space-y-7"
      aria-labelledby="notifications-title"
    >
      <header className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="notifications-eyebrow">Your workspace inbox</p>
          <h1 id="notifications-title">Notifications</h1>
          <p className="notifications-description">
            Stay up to date with the work happening across your organization.
          </p>
          <Badge className="notifications-count mt-4">
            {inbox.unread_count} unread across your inbox
          </Badge>
        </div>
        {inbox.unread_count > 0 && <MarkNotificationsRead />}
      </header>
      <Form
        key={kind}
        action="/notifications"
        className="notifications-filters"
        aria-label="Notification filters"
      >
        <label className="grid flex-1 gap-2 text-sm font-medium">
          Notification type
          <CatalogSelect
            name="kind"
            label="Notification type"
            defaultValue={kind}
            options={[
              { value: "", label: "All notifications" },
              ...Object.entries(notificationKinds).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
        </label>
        <Button type="submit" className="notification-button">
          Apply filter
        </Button>
        {kind && (
          <Button
            variant="ghost"
            className="notification-button"
            render={<Link href="/notifications" />}
            nativeButton={false}
            role="link"
          >
            Clear filter
          </Button>
        )}
      </Form>
      {inbox.items.length === 0 && (
        <Card className="notifications-empty">
          <span className="notifications-empty-icon">
            <Bell size={28} aria-hidden="true" />
          </span>
          <h2>
            {kind
              ? "No notifications match this filter."
              : "No notifications yet."}
          </h2>
          <p>
            {kind
              ? "Choose another type to see more updates."
              : "Updates from your team and daily operations will appear here."}
          </p>
          {kind && (
            <Button
              variant="outline"
              className="notification-button"
              render={<Link href="/notifications" />}
              nativeButton={false}
              role="link"
            >
              View all notifications
            </Button>
          )}
        </Card>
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
          <section key={label} className="space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-medium">
              {label}
              <span className="text-sm font-normal text-muted-foreground">
                ({notices.length} on this page)
              </span>
            </h2>
            <Card className="notifications-list">
              <ul>
                {notices.map((notice) => {
                  const href = notificationLink(notice);
                  const Icon = icons[notice.kind];
                  return (
                    <li
                      key={notice.id}
                      className={`notification-row ${read ? "" : "notification-unread"}`}
                    >
                      <span className="notification-kind-icon">
                        <Icon size={20} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-2 break-words">
                        <Badge variant="outline" className="notification-kind">
                          {notificationKinds[notice.kind]}
                        </Badge>
                        <h3 className="font-medium">
                          {href ? (
                            <Link
                              href={href}
                              className="notification-title-link"
                            >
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
            </Card>
          </section>
        );
      })}
      <footer className="flex flex-wrap items-center justify-between gap-4 text-sm text-muted-foreground">
        <p>25 notifications per page</p>
        <nav
          aria-label="Pagination"
          className="flex flex-wrap items-center gap-3"
        >
          {page > 1 && (
            <Button
              variant="outline"
              className="notification-button"
              render={<Link href={pageLink(page - 1)} />}
              nativeButton={false}
              role="link"
            >
              Previous page
            </Button>
          )}
          <span aria-current="page">Page {page}</span>
          {inbox.has_more && (
            <Button
              variant="outline"
              className="notification-button"
              render={<Link href={pageLink(page + 1)} />}
              nativeButton={false}
              role="link"
            >
              Next page
            </Button>
          )}
        </nav>
      </footer>
    </section>
  );
}
