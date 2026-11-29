"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { History, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
      className="audit-drawer fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-md overflow-y-auto p-6"
    >
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="transaction-eyebrow">Event details</p>
          <h2 id="audit-entry-title" className="text-2xl font-medium">
            Audit entry
          </h2>
        </div>
        <form method="dialog">
          <Button
            type="submit"
            variant="outline"
            className="transaction-button"
          >
            <X size={16} aria-hidden="true" /> Close
          </Button>
        </form>
      </header>
      <div className="audit-drawer-note">
        <History size={18} aria-hidden="true" />
        <p>A recorded snapshot of this organization event.</p>
      </div>
      <Card className="audit-detail-card">
        <dl className="divide-y px-4">
          {fields.map(([label, value]) => (
            <div key={label} className="py-3">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <section className="mt-5 space-y-2">
        <h3 className="font-semibold">Event details</h3>
        {metadata.length ? (
          <Card className="audit-detail-card">
            <dl className="divide-y px-4">
              {metadata.map(([key, value]) => (
                <div key={key} className="py-3">
                  <dt className="text-sm text-muted-foreground capitalize wrap-anywhere">
                    {key.replaceAll("_", " ")}
                  </dt>
                  <dd className="mt-1 wrap-anywhere">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ) : (
          <p className="text-sm text-muted-foreground">
            No additional details were recorded.
          </p>
        )}
      </section>
    </dialog>
  );
}
