"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { identityRequest } from "@/lib/identity";
import { contactKinds, type Contact, type ContactKind } from "@/lib/contacts";

const field =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-primary";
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
    <form
      onSubmit={save}
      className="max-w-xl space-y-4 rounded-lg border bg-card p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {labels.map(([key, label, type]) => (
          <label key={key} className="grid gap-1.5 text-sm font-medium">
            {label}
            <input
              className={field}
              name={key}
              type={type}
              defaultValue={contact?.[key] ?? ""}
              required={key === "name"}
              maxLength={key === "email" ? 254 : 120}
            />
          </label>
        ))}
      </div>
      {(["address", "notes"] as const).map((key) => (
        <label key={key} className="grid gap-1.5 text-sm font-medium">
          {key === "address" ? "Address" : "Notes"}
          <textarea
            className={field + " py-2"}
            name={key}
            defaultValue={contact?.[key]}
            rows={3}
            maxLength={2000}
          />
        </label>
      ))}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save " + singular}
      </button>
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
  async function archive() {
    if (
      !window.confirm(
        "Archive " +
          contact.name +
          "? The contact will remain available to view.",
      )
    )
      return;
    setPending(true);
    setError("");
    try {
      await identityRequest("/" + kind + "/" + contact.id + "/archive", "POST");
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to archive contact.",
      );
      setPending(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={archive}
        className="min-h-11 rounded-md px-3 text-sm text-destructive underline focus-visible:outline-2 disabled:opacity-60"
      >
        Archive {contactKinds[kind].singular}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
