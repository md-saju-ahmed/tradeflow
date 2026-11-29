import type { ReactNode } from "react";
import "./warehouses.css";

export default function WarehouseLayout({ children }: { children: ReactNode }) {
  return <div className="warehouse-workspace">{children}</div>;
}
