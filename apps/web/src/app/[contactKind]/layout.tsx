import { TransactionLayout } from "@/components/shared/transaction-layout";
import "./contacts.css";
import type { ReactNode } from "react";
import DashboardLayout from "../(dashboard)/layout";
import { contactKind } from "@/lib/contact-server";

export default async function ContactLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ contactKind: string }>;
}) {
  contactKind((await params).contactKind);
  return (
    <DashboardLayout>
      <TransactionLayout>{children}</TransactionLayout>
    </DashboardLayout>
  );
}
