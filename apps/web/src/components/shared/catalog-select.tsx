"use client";

import type { Ref } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function CatalogSelect({
  name,
  label,
  defaultValue = "",
  options,
  required = false,
  id,
  value,
  onValueChange,
  onBlur,
  triggerRef,
  invalid,
  describedBy,
  disabled = false,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  options: { value: string; label: string }[];
  required?: boolean;
  id?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  onBlur?: () => void;
  triggerRef?: Ref<HTMLButtonElement>;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}) {
  return (
    <Select
      name={name}
      defaultValue={value === undefined ? defaultValue : undefined}
      value={value}
      onValueChange={(next) => onValueChange?.(next ?? "")}
      items={options}
      required={required}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        ref={triggerRef}
        onBlur={onBlur}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        aria-label={label}
        className="catalog-control w-full min-h-11 bg-white"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        aria-label={label}
        className="catalog-select-popup"
        alignItemWithTrigger={false}
      >
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
