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
  return <DashboardLayout>{children}</DashboardLayout>;
}
