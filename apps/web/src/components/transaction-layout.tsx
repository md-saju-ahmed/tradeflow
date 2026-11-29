import type { ReactNode } from "react";
import "./transactions.css";

export function TransactionLayout({ children }: { children: ReactNode }) {
  return <div className="transaction-workspace">{children}</div>;
}
