"use client";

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

export function TransactionConfirmation({
  label,
  description,
  open,
  onOpenChange,
  pending,
  disabled,
  error,
  onConfirm,
}: {
  label: string;
  description: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  disabled: boolean;
  error: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogTrigger
        disabled={disabled}
        render={<Button variant="outline" className="transaction-button" />}
      >
        {label}
      </AlertDialogTrigger>
      <AlertDialogContent className="transaction-workspace">
        <AlertDialogHeader>
          <AlertDialogTitle>{label}?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            Keep unchanged
          </AlertDialogCancel>
          <Button
            onClick={onConfirm}
            disabled={pending}
            className="transaction-danger"
          >
            {pending ? "Working..." : label}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
