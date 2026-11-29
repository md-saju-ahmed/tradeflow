import Link from "next/link";
import { redirect } from "next/navigation";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { ContactEditor } from "@/components/contacts/contact-editor";
import { contactKind, loadContact } from "@/lib/contact-server";
import { contactKinds } from "@/lib/contacts";

export default async function EditContact({
  params,
}: PageProps<"/[contactKind]/[contactId]/edit">) {
  const { contactKind: value, contactId } = await params;
  const kind = contactKind(value);
  const contact = await loadContact(kind, contactId);
  if (!contact)
    return (
      <PermissionDenied description="Your role does not have access to these contacts." />
    );
  if (contact.status === "archived") redirect("/" + kind + "/" + contact.id);
  return (
    <section className="contact-page transaction-page space-y-7">
      <Link href={"/" + kind + "/" + contact.id} className="transaction-back">
        Back to {contactKinds[kind].singular}
      </Link>
      <h1 className="transaction-title">Edit {contactKinds[kind].singular}</h1>
      <p className="transaction-description">
        Keep business details and contact information up to date.
      </p>
      <ContactEditor kind={kind} contact={contact} />
    </section>
  );
}
