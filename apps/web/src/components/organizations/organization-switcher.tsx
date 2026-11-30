"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import "./organization-switcher.css";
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
  const options = [
    ...(!active ? [{ value: "", label: "Choose an organization" }] : []),
    ...choices.map((choice) => ({
      value: choice.id,
      label: `${choice.name} (${roleLabels[choice.role]})`,
    })),
  ];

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
    <form
      onSubmit={switchOrganization}
      className="organization-switcher space-y-2"
    >
      <Label htmlFor="organization-choice">Organization</Label>
      <div className="organization-switcher-controls">
        <Select
          name="organization_id"
          value={selection}
          onValueChange={(value) => setSelection(value ?? "")}
          disabled={pending}
          items={options}
        >
          <SelectTrigger id="organization-choice" aria-label="Organization">
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            aria-label="Organization"
            className="organization-choice-popup"
            alignItemWithTrigger={false}
          >
            {options.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="submit"
          disabled={!selection || selection === active || pending}
          className="organization-switcher-submit"
        >
          {pending ? "Switching…" : "Switch"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
