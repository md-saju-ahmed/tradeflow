"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { identityRequest } from "@/lib/identity";

export function RevokeInvitation({ id, email }: { id: string; email: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function revoke() {
    if (!window.confirm(`Revoke the invitation for ${email}?`)) return;
    setPending(true);
    setError("");
    try {
      await identityRequest(`/invitations/${id}`, "DELETE");
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to revoke the invitation.",
      );
      setPending(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        onClick={revoke}
        disabled={pending}
        aria-label={`Revoke invitation for ${email}`}
        className="min-h-11 rounded-md px-3 text-sm text-destructive underline focus-visible:outline-2"
      >
        {pending ? "Revoking…" : "Revoke"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
