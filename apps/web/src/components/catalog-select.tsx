"use client";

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
}: {
  name: string;
  label: string;
  defaultValue?: string;
  options: { value: string; label: string }[];
  required?: boolean;
  id?: string;
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  return (
    <Select
      name={name}
      defaultValue={value === undefined ? defaultValue : undefined}
      value={value}
      onValueChange={(next) => onValueChange?.(next ?? "")}
      items={options}
      required={required}
    >
      <SelectTrigger
        id={id}
        aria-label={label}
        className="catalog-control w-full min-h-11 bg-white"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent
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
