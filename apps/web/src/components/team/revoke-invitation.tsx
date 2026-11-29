"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { TransactionConfirmation } from "@/components/shared/transaction-confirmation";
import { identityRequest } from "@/lib/identity";

export function RevokeInvitation({ id, email }: { id: string; email: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  async function revoke() {
    setPending(true);
    setError("");
    try {
      await identityRequest(`/invitations/${id}`, "DELETE");
      setOpen(false);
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
      <TransactionConfirmation
        label="Revoke"
        triggerLabel={`Revoke invitation for ${email}`}
        description={`Revoke the invitation for ${email}? The invitation link will no longer work.`}
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setError("");
        }}
        pending={pending}
        disabled={pending}
        error={error}
        onConfirm={() => void revoke()}
      />
    </div>
  );
}
