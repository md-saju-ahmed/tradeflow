"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CatalogSelect } from "@/components/catalog-select";
import { Button } from "@/components/ui/button";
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

  async function update(change: { role: string } | { status: string }) {
    setPending(true);
    setMessage("");
    try {
      await identityRequest(`/members/${id}`, "PATCH", change);
      setMessage("Membership updated.");
      router.refresh();
    } catch (error) {
      setMessage(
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
        <Button
          type="button"
          disabled={pending}
          onClick={() => {
            const next = status === "active" ? "inactive" : "active";
            if (
              next === "inactive" &&
              !window.confirm(`Deactivate ${name} in this organization?`)
            )
              return;
            void update({ status: next });
          }}
          variant="ghost"
          className={`transaction-button ${status === "active" ? "transaction-danger" : ""}`}
        >
          {status === "active" ? "Deactivate" : "Reactivate"}
        </Button>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
