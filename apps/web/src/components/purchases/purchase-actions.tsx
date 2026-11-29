"use client";

import { TransactionConfirmation } from "@/components/shared/transaction-confirmation";
import { Button } from "@/components/ui/button";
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
  const [confirmOpen, setConfirmOpen] = useState(false);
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
      setConfirmOpen(false);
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
        {available.map((action) =>
          action === "cancel" ? (
            <TransactionConfirmation
              key={action}
              label={actions[action]}
              description="Cancel the remaining quantities on this purchase order? Received stock and order history will be preserved."
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              pending={pending === action}
              disabled={pending !== null}
              error={error}
              onConfirm={() => void apply(action)}
            />
          ) : (
            <Button
              key={action}
              type="button"
              onClick={() => void apply(action)}
              disabled={pending !== null}
              className="transaction-button"
            >
              {pending === action ? "Working..." : actions[action]}
            </Button>
          ),
        )}
      </div>
      {error && !confirmOpen && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
