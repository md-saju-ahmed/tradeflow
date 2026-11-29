"use client";

import { TransactionConfirmation } from "@/components/shared/transaction-confirmation";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { identityRequest } from "@/lib/identity";

export function SalesAction({
  id,
  action,
}: {
  id: string;
  action: "confirm" | "cancel" | "issue-invoice";
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const key = useRef<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const label = {
    confirm: "Confirm order",
    cancel: "Cancel order",
    "issue-invoice": "Issue invoice",
  }[action];
  async function submit() {
    key.current ??= crypto.randomUUID();
    setPending(true);
    setError("");
    try {
      const headers = { "Idempotency-Key": key.current };
      if (action === "issue-invoice") {
        const invoice = await identityRequest(
          "/invoices",
          "POST",
          { sales_order_id: id },
          headers,
        );
        router.push("/invoices/" + invoice.id);
      } else {
        await identityRequest(
          "/sales-orders/" + id + "/actions/" + action,
          "POST",
          undefined,
          headers,
        );
        setConfirmOpen(false);
        router.refresh();
      }
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to update the order.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-2">
      {action === "cancel" ? (
        <TransactionConfirmation
          label={label}
          description="Cancel this order and release outstanding reservations? Fulfilled quantities will remain in the order history."
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          pending={pending}
          disabled={pending}
          error={error}
          onConfirm={() => void submit()}
        />
      ) : (
        <Button
          type="button"
          onClick={submit}
          disabled={pending}
          className="transaction-button"
        >
          {pending ? "Working..." : label}
        </Button>
      )}
      {error && !confirmOpen && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
