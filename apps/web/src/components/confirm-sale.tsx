"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { identityRequest } from "@/lib/identity";

export function ConfirmSale({ id }: { id: string }) {
  const router = useRouter();
  const key = useRef<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    key.current ??= crypto.randomUUID();
    setPending(true);
    setError("");
    try {
      await identityRequest(
        "/sales-orders/" + id + "/actions/confirm",
        "POST",
        undefined,
        { "Idempotency-Key": key.current },
      );
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to confirm the order.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={confirm}
        disabled={pending}
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
      >
        {pending ? "Confirming…" : "Confirm order"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
