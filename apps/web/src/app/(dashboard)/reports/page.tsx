import { BarChart3, ShoppingBag, Warehouse, PackageSearch } from "lucide-react";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { currentAccount } from "@/lib/current-account";
import { reportNames } from "@/lib/reports";

export default async function Reports() {
  const { role } = await currentAccount();
  if (role !== "owner" && role !== "manager")
    return <PermissionDenied href="/dashboard" label="Back to dashboard" />;
  const details = {
    sales: {
      icon: BarChart3,
      description: "Issued invoices, daily sales, and totals by currency.",
    },
    purchases: {
      icon: ShoppingBag,
      description: "Accepted receipts, daily purchasing, and supplier totals.",
    },
    "inventory-valuation": {
      icon: Warehouse,
      description: "Estimated on-hand value by warehouse and category.",
    },
    "low-stock": {
      icon: PackageSearch,
      description: "Available quantities against warehouse stock thresholds.",
    },
  };
  return (
    <section className="transaction-page space-y-7">
      <header>
        <p className="transaction-eyebrow">Know your operation</p>
        <h1 className="transaction-title">Reports</h1>
        <p className="transaction-description">
          Turn your sales, purchasing, and inventory records into a clearer
          view.
        </p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2">
        {Object.entries(reportNames).map(([key, name]) => {
          const { icon: Icon, description } =
            details[key as keyof typeof details];
          return (
            <li key={key}>
              <Card className="report-hub-card">
                <Link href={`/reports/${key}`}>
                  <span className="report-hub-icon">
                    <Icon size={24} aria-hidden="true" />
                  </span>
                  <h2>{name}</h2>
                  <p>{description}</p>
                  <span className="report-hub-action">Open report</span>
                </Link>
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
