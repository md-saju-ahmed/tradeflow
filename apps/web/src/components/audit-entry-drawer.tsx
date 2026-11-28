"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { purchaseDate } from "@/lib/purchases";

export type AuditEntry = {
  id: string;
  actor: string;
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
};

export type AuditDetail = AuditEntry & { metadata: Record<string, string> };

export function AuditEntryDrawer({
  entry,
  closeHref,
}: {
  entry: AuditDetail;
  closeHref: string;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  const fields = [
    ["Action", entry.action],
    ["Actor", entry.actor],
    ["Actor ID", entry.actor_id],
    ["Entity type", entry.entity_type],
    ["Entity ID", entry.entity_id],
    ["Time", purchaseDate.format(new Date(entry.created_at)) + " UTC"],
  ];
  const metadata = Object.entries(entry.metadata).sort(([left], [right]) =>
    left.localeCompare(right),
  );
  return (
    <dialog
      ref={dialog}
      aria-labelledby="audit-entry-title"
      onClose={() => router.replace(closeHref, { scroll: false })}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-md overflow-y-auto border-l bg-card p-6 text-card-foreground shadow-lg backdrop:bg-black/40"
    >
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 id="audit-entry-title" className="text-xl font-semibold">
          Audit entry
        </h2>
        <form method="dialog">
          <button
            type="submit"
            className="min-h-11 rounded-md px-3 text-sm font-medium text-primary underline"
          >
            Close
          </button>
        </form>
      </header>
      <dl className="divide-y rounded-lg border px-4">
        {fields.map(([label, value]) => (
          <div key={label} className="py-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="wrap-break-word">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="mt-5 space-y-2">
        <h3 className="font-semibold">Event details</h3>
        {metadata.length ? (
          <dl className="divide-y rounded-lg border px-4">
            {metadata.map(([key, value]) => (
              <div key={key} className="py-3">
                <dt className="text-sm text-muted-foreground capitalize">
                  {key.replaceAll("_", " ")}
                </dt>
                <dd className="wrap-break-word">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            No additional details were recorded.
          </p>
        )}
      </section>
    </dialog>
  );
}
