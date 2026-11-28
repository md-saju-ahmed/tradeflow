"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { identityRequest } from "@/lib/identity";

export function SignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      await identityRequest("/auth/logout", "POST");
      router.replace("/login");
      router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="text-sm">
      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        className="min-h-11 rounded px-2 text-primary focus-visible:outline-2"
      >
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {failed && (
        <p role="alert" className="text-destructive">
          Unable to sign out. Try again.
        </p>
      )}
    </div>
  );
}
