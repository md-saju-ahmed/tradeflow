import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { PermissionDenied } from "@/components/shared/permission-denied";
import { ArchiveContact } from "@/components/contacts/contact-editor";
import { contactKind, loadContact } from "@/lib/contact-server";
import { contactKinds } from "@/lib/contacts";

export default async function ContactDetail({
  params,
}: PageProps<"/[contactKind]/[contactId]">) {
  const { contactKind: value, contactId } = await params;
  const kind = contactKind(value);
  const contact = await loadContact(kind, contactId);
  if (!contact)
    return (
      <PermissionDenied description="Your role does not have access to these contacts." />
    );
  const fields = [
    ["Status", contact.status === "active" ? "Active" : "Archived"],
    ["Contact person", contact.contact_person],
    ["Email", contact.email],
    ["Phone", contact.phone],
    ["Address", contact.address],
    ["Notes", contact.notes],
  ];
  return (
    <section className="contact-page transaction-page space-y-7">
      <Link href={"/" + kind} className="transaction-back">
        Back to {kind}
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 break-words transaction-title">
          {contact.name}
        </h1>
        {contact.status === "active" && (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              className="transaction-button"
              render={<Link href={"/" + kind + "/" + contact.id + "/edit"} />}
              nativeButton={false}
              role="link"
            >
              Edit {contactKinds[kind].singular}
            </Button>
            <ArchiveContact kind={kind} contact={contact} />
          </div>
        )}
      </header>
      <dl className="transaction-panel max-w-3xl divide-y">
        {fields.map(([label, value]) => (
          <div
            key={label}
            className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">
              {label === "Status" ? (
                <Badge
                  variant="outline"
                  className={`transaction-status contact-status-${contact.status}`}
                >
                  {value}
                </Badge>
              ) : (
                value || "Not set"
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
