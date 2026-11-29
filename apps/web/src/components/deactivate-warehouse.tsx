"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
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

  const [open, setOpen] = useState(false);

  async function deactivate() {
    setPending(true);
    setError("");
    try {
      await identityRequest("/warehouses/" + id + "/deactivate", "POST");
      setOpen(false);
      setPending(false);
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
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={<Button variant="outline" className="warehouse-button" />}
      >
        Deactivate warehouse
      </AlertDialogTrigger>
      <AlertDialogContent className="warehouse-workspace">
        <AlertDialogHeader>
          <AlertDialogTitle>Deactivate {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            The warehouse record will remain available. A warehouse must have no
            stock or open orders before it can be deactivated.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            disabled={pending}
            onClick={deactivate}
            className="warehouse-confirm"
          >
            {pending ? "Deactivating..." : "Deactivate warehouse"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
