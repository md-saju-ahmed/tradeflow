"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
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
    <div className="sign-out text-sm">
      <button
        type="button"
        title="Sign out"
        onClick={signOut}
        disabled={pending}
        className="inline-flex min-h-11 items-center gap-2 rounded px-2 text-primary focus-visible:outline-2"
      >
        <LogOut size={17} aria-hidden="true" />
        <span className="sign-out-label">
          {pending ? "Signing out…" : "Sign out"}
        </span>
      </button>
      {failed && (
        <p role="alert" className="text-destructive">
          Unable to sign out. Try again.
        </p>
      )}
    </div>
  );
}
