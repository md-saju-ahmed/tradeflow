import { CatalogDefinitionForm } from "@/components/products/catalog-definition-form";
import { Card } from "@/components/ui/card";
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
    <Card className="catalog-settings-card space-y-4 p-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      <details className="space-y-3">
        <summary className="cursor-pointer text-primary">
          Add {singular}
        </summary>
        <CatalogDefinitionForm
          endpoint={"/catalog/" + kind}
          submit={"Add " + singular}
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
                <CatalogDefinitionForm
                  endpoint={"/catalog/" + kind + "/" + entry.id}
                  method="PUT"
                  value={entry.name}
                  submit="Save name"
                />
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No entries yet.</p>
      )}
    </Card>
  );
}
