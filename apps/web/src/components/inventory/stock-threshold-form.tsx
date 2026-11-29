"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { reportField } from "@/components/reports/report-view";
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
    <section className="transaction-panel space-y-5">
      <h2 className="text-lg font-medium">Set a stock threshold</h2>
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
                <CatalogSelect
                  name={name}
                  label={label}
                  required
                  options={[
                    { value: "", label: "Select a " + name },
                    ...options.map((item) => ({
                      value: item.id,
                      label: item.label,
                    })),
                  ]}
                />
              </label>
            ))}
            <div className="grid gap-1 text-sm">
              <label htmlFor="stock-threshold">Threshold</label>
              <Input
                id="stock-threshold"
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
            </div>
          </fieldset>
          <Button type="submit" className="transaction-button">
            {pending ? "Saving…" : "Save threshold"}
          </Button>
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
