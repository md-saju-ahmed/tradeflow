"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CatalogSelect } from "@/components/shared/catalog-select";
import { identityRequest } from "@/lib/identity";

import type { Field } from "@/lib/identity-fields";

type FormProps = {
  fields: Field[];
  endpoint: string;
  submit: string;
  method?: "POST" | "PATCH" | "PUT";
  next?: string;
  token?: string;
  success?: string;
  appearance?: "settings" | "team" | "auth";
};

export function IdentityForm({
  fields,
  endpoint,
  submit,
  method = "POST",
  next,
  token,
  success,
  appearance = "auth",
}: FormProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState("");
  const rules = Object.fromEntries(
    fields.map((field) => {
      const minimum = field.minimum ?? 1;
      const rule =
        field.type === "email"
          ? z.email("Enter a valid email address.")
          : (field.type === "password" ? z.string() : z.string().trim())
              .min(
                minimum,
                minimum === 1
                  ? "This field is required."
                  : `Use at least ${minimum} characters.`,
              )
              .max(field.maximum ?? 128);
      return [field.name, rule];
    }),
  );
  const schema = z
    .object(rules)
    .refine(
      (values) =>
        !("confirm_password" in values) ||
        values.password === values.confirm_password,
      { path: ["confirm_password"], message: "Passwords must match." },
    );
  const { register, control, handleSubmit, formState, setError } = useForm({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(
      fields.map((field) => [field.name, field.value ?? ""]),
    ),
  });

  async function save(values: Record<string, string>) {
    setFeedback("");
    const body = { ...values };
    delete body.confirm_password;
    if (token) body.token = token;
    if (body.currency) body.currency = body.currency.toUpperCase();
    try {
      const result = await identityRequest(endpoint, method, body);
      if (next === "account") {
        router.replace(result.organization_name ? "/dashboard" : "/onboarding");
      } else if (next) {
        router.replace(next);
      } else {
        setFeedback(success ?? result?.message ?? "Saved.");
      }
      router.refresh();
    } catch (error) {
      setError("root", {
        message: error instanceof Error ? error.message : "Please try again.",
      });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(save)} className="space-y-4">
      {fields.map((field) => {
        const error = formState.errors[field.name]?.message;
        const id = `${endpoint.replaceAll("/", "-")}-${field.name}`;
        return (
          <div key={field.name} className="grid gap-1.5">
            <Label htmlFor={id}>{field.label}</Label>
            {field.options ? (
              <Controller
                name={field.name}
                control={control}
                render={({ field: select }) => (
                  <CatalogSelect
                    name={select.name}
                    label={field.label}
                    id={id}
                    value={select.value}
                    onValueChange={select.onChange}
                    onBlur={select.onBlur}
                    triggerRef={select.ref}
                    invalid={Boolean(error)}
                    describedBy={error ? `${id}-error` : undefined}
                    options={[
                      { value: "", label: "Select a role" },
                      ...(field.options ?? []),
                    ]}
                  />
                )}
              />
            ) : (
              <Input
                {...register(field.name)}
                id={id}
                type={field.type ?? "text"}
                autoComplete={field.autoComplete}
                placeholder={field.placeholder}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${id}-error` : undefined}
                className="min-h-11 w-full"
              />
            )}
            {error && (
              <p id={`${id}-error`} className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      })}
      {formState.errors.root?.message && (
        <p role="alert" className="text-sm text-destructive">
          {formState.errors.root.message}
        </p>
      )}
      {feedback && (
        <p role="status" className="text-sm text-foreground">
          {feedback}
        </p>
      )}
      <Button
        type="submit"
        className={appearance === "auth" ? "w-full" : "transaction-button"}
        disabled={formState.isSubmitting}
      >
        {formState.isSubmitting ? "Please wait…" : submit}
      </Button>
    </form>
  );
}
