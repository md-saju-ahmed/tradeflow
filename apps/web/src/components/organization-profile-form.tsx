"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { identityRequest } from "@/lib/identity";

export type OrganizationProfile = {
  name: string;
  currency: string;
  address: string | null;
  email: string | null;
  phone: string | null;
  currency_locked: boolean;
};

const fieldClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

export function OrganizationProfileForm({
  id,
  profile,
}: {
  id: string;
  profile: OrganizationProfile;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    setSaved(false);
    try {
      await identityRequest(`/organizations/${id}`, "PUT", {
        name: String(form.get("name")).trim(),
        currency: String(form.get("currency")).toUpperCase(),
        address: String(form.get("address")).trim(),
        email: String(form.get("email")).trim(),
        phone: String(form.get("phone")).trim(),
      });
      setSaved(true);
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save organization settings.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-lg border bg-card p-5">
      <fieldset disabled={pending} className="space-y-4">
        <label className="grid gap-1 text-sm font-medium">
          Organization name
          <input
            name="name"
            required
            maxLength={120}
            defaultValue={profile.name}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Currency
          <input
            name="currency"
            required
            maxLength={3}
            pattern="[A-Za-z]{3}"
            defaultValue={profile.currency}
            readOnly={profile.currency_locked}
            aria-describedby="currency-hint"
            className={fieldClass + " max-w-40 uppercase read-only:bg-muted"}
          />
        </label>
        <p id="currency-hint" className="text-sm text-muted-foreground">
          {profile.currency_locked
            ? "The first purchase or sales order has locked this currency."
            : "Enter a three-letter currency code. It locks when the first purchase or sales order is created."}
        </p>
        <label className="grid gap-1 text-sm font-medium">
          Address
          <textarea
            name="address"
            maxLength={2000}
            rows={3}
            defaultValue={profile.address ?? ""}
            className={fieldClass + " py-2"}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Organization email
          <input
            name="email"
            type="email"
            maxLength={254}
            defaultValue={profile.email ?? ""}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Phone
          <input
            name="phone"
            type="tel"
            maxLength={120}
            defaultValue={profile.phone ?? ""}
            className={fieldClass}
          />
        </label>
      </fieldset>
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save organization settings"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm">
          Organization settings saved.
        </p>
      )}
    </form>
  );
}
