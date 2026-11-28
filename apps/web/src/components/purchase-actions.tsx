"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { identityRequest } from "@/lib/identity";
import type { PurchaseStatus } from "@/lib/purchases";

const actions = {
  submit: "Submit for approval",
  approve: "Approve order",
  cancel: "Cancel order",
};
type Action = keyof typeof actions;

export function PurchaseActions({
  id,
  status,
}: {
  id: string;
  status: PurchaseStatus;
}) {
  const router = useRouter();
  const keys = useRef<Partial<Record<Action, string>>>({});
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const available: Action[] =
    status === "draft"
      ? ["submit", "cancel"]
      : status === "pending_approval"
        ? ["approve", "cancel"]
        : status === "approved" || status === "partially_received"
          ? ["cancel"]
          : [];

  async function apply(action: Action) {
    if (
      action === "cancel" &&
      !window.confirm("Cancel the remaining quantities on this purchase order?")
    )
      return;
    setPending(action);
    setError("");
    const key =
      keys.current[action] ?? (keys.current[action] = crypto.randomUUID());
    try {
      await identityRequest(
        "/purchase-orders/" + id + "/actions/" + action,
        "POST",
        undefined,
        { "Idempotency-Key": key },
      );
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to update this order.",
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {available.map((action) => (
          <button
            key={action}
            type="button"
            onClick={() => void apply(action)}
            disabled={pending !== null}
            className={
              action === "cancel"
                ? "min-h-11 rounded-md px-3 text-sm text-destructive underline focus-visible:outline-2 disabled:opacity-60"
                : "min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            }
          >
            {pending === action ? "Working…" : actions[action]}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
