"use client";

import { Building2, LockKeyhole } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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

const fieldClass = "min-h-11 w-full";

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
    <Card className="settings-panel">
      <div>
        <span className="settings-section-icon">
          <Building2 size={20} aria-hidden="true" />
        </span>
        <h2>Business profile</h2>
        <p className="settings-panel-description">
          Business details used across your organization and on issued invoices.
        </p>
      </div>
      <form onSubmit={save} className="space-y-5">
        <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="organization-name">Organization name</Label>
            <Input
              id="organization-name"
              name="name"
              required
              maxLength={120}
              defaultValue={profile.name}
              className={fieldClass}
            />
          </div>
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="organization-currency">Currency</Label>
              {profile.currency_locked && (
                <span className="settings-lock">
                  <LockKeyhole size={12} aria-hidden="true" />
                  Locked
                </span>
              )}
            </div>
            <Input
              id="organization-currency"
              name="currency"
              required
              maxLength={3}
              pattern="[A-Za-z]{3}"
              defaultValue={profile.currency}
              readOnly={profile.currency_locked}
              aria-describedby="currency-hint"
              className={fieldClass + " max-w-40 uppercase read-only:bg-muted"}
            />
          </div>
          <p
            id="currency-hint"
            className="settings-currency-note sm:col-span-2"
          >
            {profile.currency_locked
              ? "The first purchase or sales order has locked this currency."
              : "Enter a three-letter currency code. It locks when the first purchase or sales order is created."}
          </p>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="organization-address">Address</Label>
            <Textarea
              id="organization-address"
              name="address"
              maxLength={2000}
              rows={3}
              defaultValue={profile.address ?? ""}
              className={fieldClass}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="organization-email">Organization email</Label>
            <Input
              id="organization-email"
              name="email"
              type="email"
              maxLength={254}
              defaultValue={profile.email ?? ""}
              className={fieldClass}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="organization-phone">Phone</Label>
            <Input
              id="organization-phone"
              name="phone"
              type="tel"
              maxLength={120}
              defaultValue={profile.phone ?? ""}
              className={fieldClass}
            />
          </div>
        </fieldset>
        <Button type="submit" disabled={pending} className="transaction-button">
          {pending ? "Saving..." : "Save organization settings"}
        </Button>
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
    </Card>
  );
}
