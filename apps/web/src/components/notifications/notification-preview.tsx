import Link from "next/link";
import { Bell } from "lucide-react";
import { notificationLink, type Inbox } from "@/lib/notifications";

export function NotificationPreview({ inbox }: { inbox: Inbox | null }) {
  if (!inbox)
    return (
      <Link
        href="/notifications"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-primary"
      >
        <Bell size={18} aria-hidden="true" />
        <span className="notification-preview-label">Notifications</span>
      </Link>
    );
  return (
    <details className="basis-full sm:relative sm:basis-auto">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-primary">
        <Bell size={18} aria-hidden="true" />
        <span className="notification-preview-label">Notifications</span>
        {inbox.unread_count > 0 && (
          <span
            aria-label={`${inbox.unread_count} unread notifications`}
            className="notification-preview-unread rounded bg-muted px-2 py-1 text-xs text-foreground"
          >
            {inbox.unread_count > 99 ? "99+" : inbox.unread_count}
          </span>
        )}
      </summary>
      <div className="space-y-2 rounded-lg border bg-card px-4 py-3 text-sm sm:absolute sm:right-0 sm:z-10 sm:w-72 sm:shadow-sm">
        {inbox.items.length ? (
          <ul className="divide-y">
            {inbox.items.map((notice) => {
              const href = notificationLink(notice);
              return (
                <li key={notice.id} className="space-y-1 py-2">
                  <p className="font-medium">
                    {href ? (
                      <Link
                        href={href}
                        className="text-primary hover:opacity-80"
                      >
                        {notice.title}
                      </Link>
                    ) : (
                      notice.title
                    )}
                    {notice.read_at === null && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        Unread
                      </span>
                    )}
                  </p>
                  <p className="line-clamp-2 wrap-break-word text-muted-foreground">
                    {notice.message}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground">No notifications yet.</p>
        )}
        <Link
          href="/notifications"
          className="inline-flex min-h-11 items-center text-primary hover:opacity-80"
        >
          View all notifications
        </Link>
      </div>
    </details>
  );
}
