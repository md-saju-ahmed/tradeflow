export type Cell = string | [string, string];
export type TableView = {
  headers: string[];
  numeric: number[];
  rows: Cell[][];
};
export type Feature = TableView & {
  label: string;
  title: string;
  description: string;
  checks: string[];
  detail: string;
  stats: string[][];
  note: string;
  sub: string;
};
const orderRows: Cell[][] = [
  ["SO-0089", "Cedar Retail", "$1,240.00", ["Confirmed", "neutral"]],
  ["SO-0088", "West & Co.", "$860.00", ["Partially fulfilled", "orange"]],
  ["SO-0087", "Fieldwork Goods", "$390.00", ["Confirmed", "neutral"]],
  ["SO-0086", "Oak Supply", "$720.00", ["Fulfilled", "green"]],
];
const stockRows: Cell[][] = [
  ["Kraft shipping box", "480", "120", "360", ["In stock", "green"]],
  ["Packing tape · 48 mm", "64", "48", "16", ["Low stock", "orange"]],
  ["Paper mailer · Medium", "320", "36", "284", ["In stock", "green"]],
  ["Stretch wrap · 500 mm", "140", "20", "120", ["In stock", "green"]],
];
export const features: Record<string, Feature> = {
  inventory: {
    label: "Inventory management",
    title: "Know exactly where your stock stands.",
    description:
      "Track stock across warehouses, see what’s available, and keep a clear history of every movement. No mental math required.",
    checks: [
      "Multi-warehouse stock visibility",
      "On-hand, reserved & available quantities",
      "A traceable stock movement history",
    ],
    detail: "Inventory · Main warehouse",
    stats: [
      ["1,004", "On hand"],
      ["224", "Reserved"],
      ["780", "Available"],
    ],
    headers: ["Product", "Available", "Status"],
    numeric: [1],
    rows: stockRows.map((row) => [row[0], row[3], row[4]]),
    note: "Every unit, accounted for.",
    sub: "Sample data · Main warehouse",
  },
  procurement: {
    label: "Purchasing & receiving",
    title: "Keep the whole purchase in view.",
    description:
      "From a supplier order to its final receipt, see what’s approved, what has arrived, and what you’re still waiting on.",
    checks: [
      "Purchase approval before receiving",
      "Full and partial goods receipts",
      "Accepted receipts update stock",
    ],
    detail: "Purchase order · PO-0042",
    stats: [
      ["100", "Ordered"],
      ["60", "Received"],
      ["40", "Remaining"],
    ],
    headers: ["Purchase order", "Supplier", "Status"],
    numeric: [],
    rows: [
      ["PO-0042", "Northline Packaging", ["Partially received", "orange"]],
      ["PO-0041", "Cedar Materials", ["Approved", "neutral"]],
      ["PO-0040", "Oak Packaging", ["Received", "green"]],
      ["PO-0039", "Fieldwork Goods", ["Received", "green"]],
    ],
    note: "Know what’s still on the way.",
    sub: "Sample data · Supplier purchase orders",
  },
  sales: {
    label: "Sales orders & fulfillment",
    title: "A clear next step for every order.",
    description:
      "See available stock before you commit. Reserve it when an order is confirmed, then fulfill in full or in parts.",
    checks: [
      "Availability checked on confirmation",
      "Partial fulfillment, clearly tracked",
      "Invoice closed orders for fulfilled units",
    ],
    detail: "Sales orders · Sample organization",
    stats: [
      ["12", "Confirmed"],
      ["6", "Partially fulfilled"],
      ["42", "Fulfilled this month"],
    ],
    headers: ["Order", "Customer", "Status"],
    numeric: [],
    rows: orderRows.map((row) => [row[0], row[1], row[3]]),
    note: "From commitment to completion.",
    sub: "Sample data · Customer sales orders",
  },
};
