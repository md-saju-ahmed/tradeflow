"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { reportButton, reportField } from "@/components/report-view";
import { identityRequest } from "@/lib/identity";

type Choice = { id: string; label: string };

export function StockThresholdForm({
  warehouses,
  products,
}: {
  warehouses: Choice[];
  products: Choice[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    setSaved(false);
    try {
      await identityRequest(
        `/warehouses/${fields.get("warehouse")}/stock-thresholds/${fields.get("product")}`,
        "PUT",
        { threshold: String(fields.get("threshold")) },
      );
      setSaved(true);
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save the threshold.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="text-xl font-semibold">Set a stock threshold</h2>
      {warehouses.length && products.length ? (
        <form onSubmit={update} className="space-y-3">
          <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["warehouse", "Warehouse", warehouses],
                ["product", "Product", products],
              ] as const
            ).map(([name, label, options]) => (
              <label key={name} className="grid min-w-0 gap-1 text-sm">
                {label}
                <select
                  name={name}
                  required
                  defaultValue=""
                  className={reportField + " w-full"}
                >
                  <option value="">Select a {name}</option>
                  {options.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className="grid gap-1 text-sm">
              Threshold
              <input
                name="threshold"
                inputMode="decimal"
                required
                pattern="[0-9]{1,14}(\.[0-9]{1,4})?"
                maxLength={19}
                aria-describedby="threshold-hint"
                className={reportField}
              />
              <span id="threshold-hint" className="text-muted-foreground">
                Enter 0 to disable low-stock reporting for this pair.
              </span>
            </label>
          </fieldset>
          <button type="submit" className={reportButton}>
            {pending ? "Saving…" : "Save threshold"}
          </button>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {saved && (
            <p role="status" className="text-sm">
              Threshold saved.
            </p>
          )}
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Add an active warehouse and product to set a threshold.
        </p>
      )}
    </section>
  );
}
