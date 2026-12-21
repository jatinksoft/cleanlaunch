import type { AdminDirectoryOrder } from "@/lib/admin";

/** Progress, due date and lateness of one order (shared by the list and the order page). */
export function orderStats(o: AdminDirectoryOrder) {
  const items = o.directory_order_items;
  const tasks = o.directory_order_tasks;
  const sent = items.filter((i) => i.status === "submitted" || i.status === "live").length;
  const live = items.filter((i) => i.status === "live").length;
  const tasksDone = tasks.filter((t) => t.status === "done").length;
  const total = items.length + tasks.length;
  const due = o.paid_at ? new Date(new Date(o.paid_at).getTime() + o.delivery_days * 86_400_000).toISOString() : null;
  const open = o.status === "paid" || o.status === "in_progress";
  const late = !!due && open && due < new Date().toISOString();
  return { sent, live, tasksDone, total, done: sent + tasksDone, due, open, late };
}
