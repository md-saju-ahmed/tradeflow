"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { Button } from "@/components/ui/button";
import { TransactionConfirmation } from "@/components/shared/transaction-confirmation";
import { identityRequest, roleLabels } from "@/lib/identity";

export function MemberControls({
  id,
  name,
  role,
  status,
}: {
  id: string;
  name: string;
  role: keyof typeof roleLabels;
  status: string;
}) {
  const router = useRouter();
  const [nextRole, setRole] = useState(role);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [deactivating, setDeactivating] = useState(false);
  const [error, setError] = useState("");

  async function update(change: { role: string } | { status: string }) {
    setPending(true);
    setMessage("");
    setError("");
    try {
      await identityRequest(`/members/${id}`, "PATCH", change);
      setMessage("Membership updated.");
      setDeactivating(false);
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update the membership.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="team-member-controls space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <CatalogSelect
          name={`role-${id}`}
          label={`Role for ${name}`}
          value={nextRole}
          disabled={pending}
          onValueChange={(value) => setRole(value as keyof typeof roleLabels)}
          options={Object.entries(roleLabels).map(([value, label]) => ({
            value,
            label,
          }))}
        />
        <Button
          type="button"
          aria-label={`Save role for ${name}`}
          disabled={pending || nextRole === role}
          onClick={() => void update({ role: nextRole })}
          variant="outline"
          className="transaction-button"
        >
          Save role
        </Button>
        {status === "active" ? (
          <TransactionConfirmation
            label="Deactivate"
            triggerLabel={`Deactivate ${name}`}
            description={`Deactivate ${name} in this organization? They will lose access until an Owner reactivates their membership.`}
            open={deactivating}
            onOpenChange={(next) => {
              setDeactivating(next);
              setError("");
            }}
            pending={pending}
            disabled={pending}
            error={error}
            onConfirm={() => void update({ status: "inactive" })}
          />
        ) : (
          <Button
            type="button"
            disabled={pending}
            onClick={() => void update({ status: "active" })}
            variant="ghost"
            className="transaction-button"
          >
            Reactivate
          </Button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      {error && !deactivating && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
