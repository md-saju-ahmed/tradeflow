import { Input } from "@/components/ui/input";
import type { ReactNode } from "react";

export const reportField =
  "min-h-11 rounded-md border border-input bg-background px-3 text-sm";
export const reportButton =
  "inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60";

export function ReportDateFields({ filters }: { filters: URLSearchParams }) {
  return (
    <>
      <label className="grid gap-1 text-sm">
        Start date (UTC)
        <Input
          type="date"
          name="start"
          className={reportField}
          defaultValue={filters.get("start") ?? ""}
        />
      </label>
      <label className="grid gap-1 text-sm">
        End date (UTC)
        <Input
          type="date"
          name="end"
          className={reportField}
          defaultValue={filters.get("end") ?? ""}
        />
      </label>
    </>
  );
}

export function ReportTable({
  label,
  columns,
  rows,
  empty,
}: {
  label: string;
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
  empty: string;
}) {
  if (!rows.length)
    return (
      <p className="report-empty text-sm text-muted-foreground">{empty}</p>
    );
  return (
    <div
      className="report-table-scroll overflow-x-auto rounded-lg border bg-card"
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table className="report-table w-full text-left text-sm">
        <caption className="sr-only">{label}</caption>
        <thead className="bg-muted">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="whitespace-nowrap px-4 py-3"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map(({ id, cells }) => (
            <tr key={id}>
              <th scope="row" className="px-4 py-3 font-medium">
                {cells[0]}
              </th>
              {cells.slice(1).map((cell, index) => (
                <td key={columns[index + 1]} className="px-4 py-3 tabular-nums">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
