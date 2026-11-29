import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { ContactEditor } from "@/components/contacts/contact-editor";
import { contactKind } from "@/lib/contact-server";
import { contactKinds } from "@/lib/contacts";
import { currentAccount } from "@/lib/current-account";

export default async function NewContact({
  params,
}: PageProps<"/[contactKind]/new">) {
  const kind = contactKind((await params).contactKind);
  const { role } = await currentAccount();
  if (
    role !== "owner" &&
    role !== "manager" &&
    !(kind === "customers" && role === "sales_staff")
  )
    return (
      <PermissionDenied description="Your role does not have access to these contacts." />
    );
  return (
    <section className="contact-page transaction-page space-y-7">
      <Link href={"/" + kind} className="transaction-back">
        Back to {kind}
      </Link>
      <h1 className="transaction-title">New {contactKinds[kind].singular}</h1>
      <p className="transaction-description">
        Add the contact details your team needs for their next order.
      </p>
      <ContactEditor kind={kind} />
    </section>
  );
}
