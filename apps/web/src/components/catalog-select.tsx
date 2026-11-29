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
}: {
  name: string;
  label: string;
  defaultValue?: string;
  options: { value: string; label: string }[];
  required?: boolean;
}) {
  return (
    <Select
      name={name}
      defaultValue={defaultValue}
      items={options}
      required={required}
    >
      <SelectTrigger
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
