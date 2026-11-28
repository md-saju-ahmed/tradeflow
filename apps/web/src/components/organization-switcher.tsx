"use client";

import { useState } from "react";
import {
  identityRequest,
  roleLabels,
  type OrganizationChoice,
} from "@/lib/identity";

export function OrganizationSwitcher({
  choices,
  active,
}: {
  choices: OrganizationChoice[];
  active?: string;
}) {
  const [selection, setSelection] = useState(active ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function switchOrganization(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      await identityRequest("/organizations/switch", "POST", {
        organization_id: selection,
      });
      window.location.replace("/dashboard");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to switch organizations.",
      );
      setPending(false);
    }
  }

  return (
    <form onSubmit={switchOrganization} className="min-w-0 space-y-1">
      <label htmlFor="organization-choice" className="text-sm font-medium">
        Organization
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <select
          id="organization-choice"
          value={selection}
          onChange={(event) => setSelection(event.target.value)}
          disabled={pending}
          className="min-h-11 max-w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary"
        >
          {!active && <option value="">Choose an organization</option>}
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.name} ({roleLabels[choice.role]})
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={!selection || selection === active || pending}
          className="min-h-11 rounded-md bg-primary px-3 text-sm text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
        >
          {pending ? "Switching…" : "Switch"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
