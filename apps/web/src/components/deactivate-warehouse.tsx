"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { identityRequest } from "@/lib/identity";

export function DeactivateWarehouse({
  id,
  name,
}: {
  id: string;
  name: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function deactivate() {
    if (
      !window.confirm(
        "Deactivate " + name + "? The warehouse record will remain available.",
      )
    )
      return;
    setPending(true);
    setError("");
    try {
      await identityRequest("/warehouses/" + id + "/deactivate", "POST");
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to deactivate the warehouse.",
      );
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={deactivate}
        disabled={pending}
        className="min-h-11 rounded-md px-3 text-sm text-destructive underline focus-visible:outline-2 disabled:opacity-60"
      >
        Deactivate warehouse
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
