import Link from "next/link";
import { ContactDenied } from "@/components/contact-denied";
import { ArchiveContact } from "@/components/contact-editor";
import { contactKind, loadContact } from "@/lib/contact-server";
import { contactKinds } from "@/lib/contacts";

export default async function ContactDetail({
  params,
}: PageProps<"/[contactKind]/[contactId]">) {
  const { contactKind: value, contactId } = await params;
  const kind = contactKind(value);
  const contact = await loadContact(kind, contactId);
  if (!contact) return <ContactDenied />;
  const fields = [
    ["Status", contact.status === "active" ? "Active" : "Archived"],
    ["Contact person", contact.contact_person],
    ["Email", contact.email],
    ["Phone", contact.phone],
    ["Address", contact.address],
    ["Notes", contact.notes],
  ];
  return (
    <section className="space-y-5">
      <Link href={"/" + kind} className="text-sm text-primary underline">
        Back to {kind}
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 break-words text-3xl font-semibold">
          {contact.name}
        </h1>
        {contact.status === "active" && (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={"/" + kind + "/" + contact.id + "/edit"}
              className="text-primary underline"
            >
              Edit {contactKinds[kind].singular}
            </Link>
            <ArchiveContact kind={kind} contact={contact} />
          </div>
        )}
      </header>
      <dl className="max-w-2xl divide-y rounded-lg border bg-card px-5">
        {fields.map(([label, value]) => (
          <div
            key={label}
            className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">
              {value || "Not set"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
