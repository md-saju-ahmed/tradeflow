import { IdentityForm } from "@/components/identity-form";
import type { Definition } from "@/lib/catalog";

export function CatalogDefinitions({
  kind,
  title,
  singular,
  entries,
}: {
  kind: "categories" | "units";
  title: string;
  singular: string;
  entries: Definition[];
}) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-5">
      <h2 className="text-xl font-semibold">{title}</h2>
      <details className="space-y-3">
        <summary className="cursor-pointer text-primary">
          Add {singular}
        </summary>
        <IdentityForm
          fields={[{ name: "name", label: "Name", maximum: 120 }]}
          endpoint={"/catalog/" + kind}
          submit={"Add " + singular}
          success="Entry added."
        />
      </details>
      {entries.length ? (
        <ul className="divide-y">
          {entries.map((entry) => (
            <li key={entry.id} className="py-3">
              <details className="space-y-3">
                <summary className="cursor-pointer break-words">
                  {entry.name}
                </summary>
                <IdentityForm
                  fields={[
                    {
                      name: "name",
                      label: "Name",
                      maximum: 120,
                      value: entry.name,
                    },
                  ]}
                  endpoint={"/catalog/" + kind + "/" + entry.id}
                  method="PUT"
                  submit="Save name"
                />
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No entries yet.</p>
      )}
    </section>
  );
}
