"use client";

import { Button } from "@/components/ui/button";
import { Check, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { identityRequest } from "@/lib/identity";
import type { NotificationPreferences } from "@/lib/notifications";

export function MarkNotificationsRead({ id }: { id?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function markRead() {
    setPending(true);
    setError("");
    try {
      await identityRequest(
        id ? `/notifications/${id}/read` : "/notifications/read-all",
        "PUT",
      );
      router.refresh();
    } catch {
      setError("Unable to mark notifications as read.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="notification-read-action">
      <Button
        type="button"
        onClick={markRead}
        disabled={pending}
        variant="outline"
        className="notification-button"
      >
        {id ? <Check aria-hidden="true" /> : <CheckCheck aria-hidden="true" />}
        {pending ? "Saving…" : id ? "Mark as read" : "Mark all as read"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function NotificationPreferenceForm({
  preferences,
}: {
  preferences: NotificationPreferences;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    setSaved(false);
    try {
      await identityRequest("/auth/notification-preferences", "PUT", {
        low_stock_email: data.has("low_stock_email"),
        order_email: data.has("order_email"),
      });
      setSaved(true);
    } catch {
      setError("Unable to save notification preferences.");
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-3">
      <fieldset disabled={pending} className="space-y-1">
        {(
          [
            ["low_stock_email", "Low-stock alerts"],
            ["order_email", "Purchase and sales order updates"],
          ] as const
        ).map(([name, label]) => (
          <label
            key={name}
            className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
          >
            <input
              type="checkbox"
              name={name}
              defaultChecked={preferences[name]}
              className="size-4 accent-primary"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save preferences"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm">
          Notification preferences saved.
        </p>
      )}
    </form>
  );
}
