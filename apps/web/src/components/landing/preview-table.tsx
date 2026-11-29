import type { Cell, TableView } from "./preview-data";

export function TableHead({ view }: { view: TableView }) {
  return (
    <tr>
      {view.headers.map((label, index) => (
        <th
          key={label}
          scope="col"
          className={view.numeric.includes(index) ? "numeric" : undefined}
        >
          {label}
        </th>
      ))}
    </tr>
  );
}
export function TableBody({
  rows,
  numeric,
}: {
  rows: Cell[][];
  numeric: number[];
}) {
  return rows.map((row, index) => (
    <tr key={index}>
      {row.map((value, column) => (
        <td
          key={column}
          className={numeric.includes(column) ? "numeric" : undefined}
        >
          {Array.isArray(value) ? (
            <span className={"status status-" + value[1]}>{value[0]}</span>
          ) : (
            value
          )}
        </td>
      ))}
    </tr>
  ));
}
