"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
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
      <Button
        type="button"
        onClick={revoke}
        disabled={pending}
        aria-label={`Revoke invitation for ${email}`}
        variant="ghost"
        className="transaction-button transaction-danger"
      >
        {pending ? "Revoking…" : "Revoke"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
