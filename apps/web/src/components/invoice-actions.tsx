"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { identityRequest } from "@/lib/identity";
import { purchaseAmount } from "@/lib/purchases";

const inputClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

export function InvoiceActions({
  id,
  currency,
  outstanding,
  canVoid,
}: {
  id: string;
  currency: string;
  outstanding: string;
  canVoid: boolean;
}) {
  const router = useRouter();
  const paymentKey = useRef<{ body: string; key: string } | null>(null);
  const voidKey = useRef<string | null>(null);
  const [pending, setPending] = useState<"payment" | "void" | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const data = {
      amount: String(fields.get("amount")).trim(),
      payment_date: String(fields.get("payment_date")),
      method: String(fields.get("method")).trim(),
      reference: String(fields.get("reference")).trim(),
      notes: String(fields.get("notes")).trim(),
    };
    const body = JSON.stringify(data);
    if (paymentKey.current?.body !== body)
      paymentKey.current = { body, key: crypto.randomUUID() };
    setPending("payment");
    setError("");
    setSuccess("");
    try {
      await identityRequest(`/invoices/${id}/payments`, "POST", data, {
        "Idempotency-Key": paymentKey.current.key,
      });
      paymentKey.current = null;
      form.reset();
      setSuccess("Payment recorded.");
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to record payment.",
      );
    } finally {
      setPending(null);
    }
  }

  async function voidInvoice() {
    if (
      !window.confirm(
        "Void this invoice? It will stay in history and the sales order can be invoiced again.",
      )
    )
      return;
    voidKey.current ??= crypto.randomUUID();
    setPending("void");
    setError("");
    setSuccess("");
    try {
      await identityRequest(`/invoices/${id}/actions/void`, "POST", undefined, {
        "Idempotency-Key": voidKey.current,
      });
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to void invoice.",
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-4">
      {Number(outstanding) > 0 && (
        <form
          onSubmit={record}
          className="max-w-xl space-y-3 rounded-lg border bg-card p-4"
        >
          <h3 className="font-semibold">Record a manual payment</h3>
          <p id="payment-limit" className="text-sm text-muted-foreground">
            Outstanding {purchaseAmount(outstanding, currency)}
          </p>
          <fieldset
            disabled={pending !== null}
            className="grid gap-3 sm:grid-cols-2"
          >
            <label className="grid gap-1 text-sm">
              Amount ({currency})
              <input
                name="amount"
                inputMode="decimal"
                required
                maxLength={35}
                pattern="(?=.*[1-9])[0-9]{1,26}(\.[0-9]{1,8})?"
                title="Enter a positive amount with up to eight decimal places."
                aria-describedby="payment-limit"
                className={inputClass}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Payment date
              <input
                name="payment_date"
                type="date"
                required
                className={inputClass}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Method
              <input
                name="method"
                required
                maxLength={80}
                className={inputClass}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Reference
              <input
                name="reference"
                required
                maxLength={120}
                className={inputClass}
              />
            </label>
            <label className="grid gap-1 text-sm sm:col-span-2">
              Notes (optional)
              <textarea
                name="notes"
                rows={2}
                maxLength={1000}
                className={inputClass + " py-2"}
              />
            </label>
            <button
              type="submit"
              className="min-h-11 justify-self-start rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              {pending === "payment" ? "Recording…" : "Record payment"}
            </button>
          </fieldset>
        </form>
      )}
      {canVoid && (
        <button
          type="button"
          onClick={voidInvoice}
          disabled={pending !== null}
          className="min-h-11 rounded-md px-3 text-sm text-destructive underline disabled:opacity-60"
        >
          {pending === "void" ? "Voiding…" : "Void invoice"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="text-sm">
          {success}
        </p>
      )}
    </div>
  );
}
