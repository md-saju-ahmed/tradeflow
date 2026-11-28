export const contactKinds = {
  suppliers: { title: "Suppliers", singular: "supplier" },
  customers: { title: "Customers", singular: "customer" },
} as const;

export type ContactKind = keyof typeof contactKinds;
export type ContactSummary = {
  id: string;
  name: string;
  contact_person: string;
  email: string | null;
  phone: string;
  status: "active" | "archived";
};
export type Contact = ContactSummary & { address: string; notes: string };
