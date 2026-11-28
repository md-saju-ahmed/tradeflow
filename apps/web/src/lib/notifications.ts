export const notificationKinds = {
  low_stock: "Low stock",
  purchase: "Purchases",
  sale: "Sales",
  team: "Team",
} as const;

export type NotificationKind = keyof typeof notificationKinds;
export type Notice = {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  target_id: string | null;
  created_at: string;
  read_at: string | null;
};

export type Inbox = {
  items: Notice[];
  unread_count: number;
  has_more: boolean;
};

export type NotificationPreferences = {
  low_stock_email: boolean;
  order_email: boolean;
};

export function notificationLink(notice: Notice) {
  if (notice.kind === "low_stock") return "/reports/low-stock";
  if (notice.kind === "team") return "/team";
  if (notice.target_id)
    return `/${notice.kind === "purchase" ? "purchase-orders" : "sales-orders"}/${notice.target_id}`;
}
