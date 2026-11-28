"use client";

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
  const key = useRef<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const label = {
    confirm: "Confirm order",
    cancel: "Cancel order",
    "issue-invoice": "Issue invoice",
  }[action];
  async function submit() {
    if (
      action === "cancel" &&
      !window.confirm(
        "Cancel this order and release any outstanding reservations? Fulfilled quantities will remain in the order history.",
      )
    )
      return;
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
      <button
        type="button"
        onClick={submit}
        disabled={pending}
        className={
          action === "cancel"
            ? "min-h-11 rounded-md px-3 text-sm text-destructive underline focus-visible:outline-2 disabled:opacity-60"
            : "min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        }
      >
        {pending ? "Working…" : label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
