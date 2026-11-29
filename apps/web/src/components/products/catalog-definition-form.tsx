"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { identityRequest } from "@/lib/identity";

export function CatalogDefinitionForm({
  endpoint,
  value = "",
  submit,
  method = "POST",
}: {
  endpoint: string;
  value?: string;
  submit: string;
  method?: "POST" | "PUT";
}) {
  const id = useId();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (!name) {
      setError("This field is required.");
      return;
    }
    setPending(true);
    setError("");
    setFeedback("");
    try {
      await identityRequest(endpoint, method, { name });
      setFeedback(method === "POST" ? "Entry added." : "Saved.");
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-4 pt-3">
      <Label htmlFor={id}>Name</Label>
      <Input
        id={id}
        name="name"
        defaultValue={value}
        required
        maxLength={120}
        className="catalog-control min-h-11"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {feedback && (
        <p role="status" className="text-sm">
          {feedback}
        </p>
      )}
      <Button type="submit" disabled={pending} className="products-button">
        {pending ? "Saving…" : submit}
      </Button>
    </form>
  );
}
