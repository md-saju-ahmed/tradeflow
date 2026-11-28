import { notFound } from "next/navigation";
import { authenticatedGet } from "./current-account";

export type Warehouse = {
  id: string;
  name: string;
  code: string;
  address: string;
  status: "active" | "inactive";
};

export async function warehouseDetails(id: string): Promise<Warehouse> {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) notFound();
  const result = await authenticatedGet("/warehouses/" + id);
  if (result.status === 404) notFound();
  if (!result.ok) throw new Error("Unable to load the warehouse.");
  return result.json();
}
