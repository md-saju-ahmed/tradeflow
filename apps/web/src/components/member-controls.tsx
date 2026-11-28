"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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
    <div className="min-w-56 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`Role for ${name}`}
          value={nextRole}
          disabled={pending}
          onChange={(event) =>
            setRole(event.target.value as keyof typeof roleLabels)
          }
          className="min-h-11 rounded-md border border-input bg-background px-2 focus-visible:outline-2 focus-visible:outline-primary"
        >
          {Object.entries(roleLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label={`Save role for ${name}`}
          disabled={pending || nextRole === role}
          onClick={() => void update({ role: nextRole })}
          className="min-h-11 rounded px-2 text-primary underline focus-visible:outline-2 disabled:opacity-60"
        >
          Save role
        </button>
        <button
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
          className="min-h-11 rounded px-2 text-primary underline focus-visible:outline-2 disabled:opacity-60"
        >
          {status === "active" ? "Deactivate" : "Reactivate"}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
