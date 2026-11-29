"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { TransactionConfirmation } from "@/components/shared/transaction-confirmation";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { identityRequest } from "@/lib/identity";
import { contactKinds, type Contact, type ContactKind } from "@/lib/contacts";

const field = "min-h-11 w-full";
const labels = [
  ["name", "Business or contact name", "text"],
  ["contact_person", "Contact person", "text"],
  ["email", "Email", "email"],
  ["phone", "Phone", "tel"],
] as const;

export function ContactEditor({
  kind,
  contact,
}: {
  kind: ContactKind;
  contact?: Contact;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const singular = contactKinds[kind].singular;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const body = Object.fromEntries(
      new FormData(event.currentTarget),
    ) as Record<string, string>;
    if (!body.email.trim()) delete body.email;
    try {
      const base = "/" + kind;
      const result = await identityRequest(
        contact ? base + "/" + contact.id : base,
        contact ? "PUT" : "POST",
        body,
      );
      router.push(base + "/" + (contact?.id ?? result.id));
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to save contact.",
      );
      setPending(false);
    }
  }
  return (
    <form onSubmit={save} className="transaction-panel max-w-3xl space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {labels.map(([key, label, type]) => (
          <div key={key} className="grid gap-1.5 text-sm font-medium">
            <Label htmlFor={"contact-" + key}>{label}</Label>
            <Input
              id={"contact-" + key}
              className={field}
              name={key}
              type={type}
              defaultValue={contact?.[key] ?? ""}
              required={key === "name"}
              maxLength={key === "email" ? 254 : 120}
            />
          </div>
        ))}
      </div>
      {(["address", "notes"] as const).map((key) => (
        <div key={key} className="grid gap-1.5 text-sm font-medium">
          <Label htmlFor={"contact-" + key}>
            {key === "address" ? "Address" : "Notes"}
          </Label>
          <Textarea
            id={"contact-" + key}
            className={field + " py-2"}
            name={key}
            defaultValue={contact?.[key]}
            rows={3}
            maxLength={2000}
          />
        </div>
      ))}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending} className="transaction-button">
          {pending ? "Saving…" : "Save " + singular}
        </Button>
        <Button
          variant="outline"
          className="transaction-button"
          render={
            <Link href={"/" + kind + (contact ? "/" + contact.id : "")} />
          }
          nativeButton={false}
          role="link"
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function ArchiveContact({
  kind,
  contact,
}: {
  kind: ContactKind;
  contact: Contact;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  async function archive() {
    setPending(true);
    setError("");
    try {
      await identityRequest("/" + kind + "/" + contact.id + "/archive", "POST");
      setOpen(false);
      setPending(false);
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to archive contact.",
      );
      setPending(false);
    }
  }
  return (
    <TransactionConfirmation
      label={"Archive " + contactKinds[kind].singular}
      description={`Archive ${contact.name}? The contact will remain available to view in your directory and history.`}
      open={open}
      onOpenChange={setOpen}
      pending={pending}
      disabled={pending}
      error={error}
      onConfirm={() => void archive()}
    />
  );
}
