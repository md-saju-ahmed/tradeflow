import Link from "next/link";
import { redirect } from "next/navigation";
import { ContactDenied } from "@/components/contact-denied";
import { ContactEditor } from "@/components/contact-editor";
import { contactKind, loadContact } from "@/lib/contact-server";
import { contactKinds } from "@/lib/contacts";

export default async function EditContact({
  params,
}: PageProps<"/[contactKind]/[contactId]/edit">) {
  const { contactKind: value, contactId } = await params;
  const kind = contactKind(value);
  const contact = await loadContact(kind, contactId);
  if (!contact) return <ContactDenied />;
  if (contact.status === "archived") redirect("/" + kind + "/" + contact.id);
  return (
    <section className="space-y-5">
      <Link
        href={"/" + kind + "/" + contact.id}
        className="text-sm text-primary underline"
      >
        Back to {contactKinds[kind].singular}
      </Link>
      <h1 className="text-3xl font-semibold">
        Edit {contactKinds[kind].singular}
      </h1>
      <ContactEditor kind={kind} contact={contact} />
    </section>
  );
}
