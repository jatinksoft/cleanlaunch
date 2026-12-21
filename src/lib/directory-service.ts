import { z } from "zod";

/** "We submit for you" packages (migration 0026). Client-safe: types, labels and the brief schema. */
export type DirectoryPlan = {
  id: string; name: string; blurb: string | null; directory_count: number; social_count: number; backlink_count: number; price_cents: number; delivery_days: number;
};
export type AdminDirectoryPlan = DirectoryPlan & { is_active: boolean; sort_order: number; updated_at: string };

export type OrderStatus = "pending" | "paid" | "in_progress" | "done" | "refunded" | "failed";
export type ItemStatus = "queued" | "submitted" | "live" | "rejected";

export const ORDER_LABEL: Record<OrderStatus, string> = {
  pending: "Awaiting payment", paid: "Paid, starting soon", in_progress: "Submitting", done: "Done", refunded: "Refunded", failed: "Payment failed",
};
export type TaskKind = "social" | "backlink";
export type TaskStatus = "queued" | "in_progress" | "done" | "rejected";
export const TASK_LABEL: Record<TaskStatus, string> = { queued: "Queued", in_progress: "Working on it", done: "Done", rejected: "Not possible" };
export const KIND_LABEL: Record<TaskKind, string> = { social: "Social profile", backlink: "Backlink" };
export type GrowthTarget = { id: string; kind: TaskKind; name: string; url: string | null; note: string | null; is_active: boolean; sort_order: number };

/** "60 directories · 5 social profiles · 10 backlinks" (zero parts left out). */
export function planParts(p: Pick<DirectoryPlan, "directory_count" | "social_count" | "backlink_count">): string[] {
  const n = (count: number, one: string, many: string) => (count ? `${count} ${count === 1 ? one : many}` : null);
  return [n(p.directory_count, "directory", "directories"), n(p.social_count, "social profile", "social profiles"), n(p.backlink_count, "backlink", "backlinks")].filter((x): x is string => !!x);
}

export const ITEM_LABEL: Record<ItemStatus, string> = { queued: "Queued", submitted: "Submitted", live: "Live", rejected: "Rejected" };

export const PLAN_COLUMNS = "id, name, blurb, directory_count, social_count, backlink_count, price_cents, delivery_days";
/** Before migration 0027 the count columns don't exist yet. */
export const PLAN_COLUMNS_V1 = "id, name, blurb, directory_count, price_cents, delivery_days";

/** What the maker fills in before paying. Same limits as the DB checks. */
export const briefSchema = z.object({
  planId: z.uuid(),
  /** The maker's Launchevo product this order is for; empty = a site not listed here. Ownership is checked on the server. */
  productId: z.union([z.literal(""), z.uuid()]).optional().transform((v) => v || null),
  productName: z.string().trim().min(2, "Product name is too short").max(60),
  productUrl: z.url({ protocol: /^https$/, message: "Use a full https:// link" }).max(200),
  tagline: z.string().trim().min(5, "Tagline is too short").max(60),
  description: z.string().trim().min(20, "Write at least 20 characters").max(500),
  contactEmail: z.union([z.literal(""), z.email("Enter a valid email").max(254)]).optional(), // empty = the account email
  notes: z.string().trim().max(500).optional().transform((v) => v || null),
  /** Directories (slugs) the maker doesn't want; the next ones in line take their place. Checked against the live list on the server. */
  skip: z.array(z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60)).max(500).optional().default([]),
});
export type Brief = z.input<typeof briefSchema>;

/** Admin form for a package. Prices are typed in rupees and stored in paise. */
export const planSchema = z.object({
  id: z.preprocess((v) => (v === "" ? undefined : v), z.uuid().optional()),
  name: z.string().trim().min(2).max(60),
  blurb: z.string().trim().max(200).transform((v) => v || null),
  directory_count: z.coerce.number().int().min(0).max(500),
  social_count: z.coerce.number().int().min(0).max(50).default(0),
  backlink_count: z.coerce.number().int().min(0).max(200).default(0),
  price: z.coerce.number().min(1, "Price must be at least 1").max(1_000_000),
  delivery_days: z.coerce.number().int().min(1).max(90),
  sort_order: z.coerce.number().int().min(-999).max(999).default(0),
  is_active: z.preprocess((v) => v === "on" || v === "1" || v === true, z.boolean()),
}).refine((p) => p.directory_count + p.social_count + p.backlink_count > 0, "Add at least one directory, social profile or backlink");

export const targetSchema = z.object({
  kind: z.enum(["social", "backlink"]),
  name: z.string().trim().min(2).max(60),
  url: z.preprocess((v) => (v === "" ? null : v), z.url({ protocol: /^https$/ }).max(200).nullable()),
  note: z.string().trim().max(200).transform((v) => v || null),
});
