import Link from "next/link";
import { ContactDenied } from "@/components/contact-denied";
import { ContactEditor } from "@/components/contact-editor";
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
    return <ContactDenied />;
  return (
    <section className="space-y-5">
      <Link href={"/" + kind} className="text-sm text-primary underline">
        Back to {kind}
      </Link>
      <h1 className="text-3xl font-semibold">
        New {contactKinds[kind].singular}
      </h1>
      <ContactEditor kind={kind} />
    </section>
  );
}
