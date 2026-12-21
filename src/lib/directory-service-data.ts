import "server-only";
import { cacheLife, cacheTag, revalidatePath } from "next/cache";
import { TAGS } from "@/lib/cache-tags";
import { publicDb } from "@/lib/supabase/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { alertAdmin, notifyUser } from "@/lib/notify";
import { formatMoney } from "@/lib/format";
import { alreadyLive, queueDirectories } from "@/lib/directory-queue";
import { PLAN_COLUMNS, PLAN_COLUMNS_V1, planParts, type DirectoryPlan } from "@/lib/directory-service";

/** Active packages for the public page. Cached for everyone; admin edits expire the tag. */
export async function getDirectoryPlans(): Promise<DirectoryPlan[]> {
  "use cache";
  cacheTag(TAGS.directoryPlans);
  cacheLife("hours");
  const run = (cols: string) =>
    publicDb.from("directory_plans").select(cols).eq("is_active", true).order("sort_order", { ascending: true }).order("price_cents", { ascending: true }).limit(12);
  let { data, error } = await run(PLAN_COLUMNS);
  if (error?.code === "42703") ({ data, error } = await run(PLAN_COLUMNS_V1)); // migration 0027 not run yet
  if (error || !data) {
    cacheLife("minutes"); // table missing (migration not run) or a blip: retry within a minute; "seconds" would make prerendered shells dynamic
    return [];
  }
  return (data as unknown as Partial<DirectoryPlan>[]).map((p) => ({ social_count: 0, backlink_count: 0, ...p }) as DirectoryPlan);
}

/**
 * Mark an order paid and queue its directories. Idempotent (only a pending order flips), so the browser
 * callback and the Razorpay webhook can both call it. Directories are the top N active ones by the admin's
 * order, skipping any the maker already has live on their own board.
 */
export async function completeDirectoryOrder(orderId: string, providerRef: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: order, error } = await admin
    .from("directory_orders")
    .update({ status: "paid", provider_ref: providerRef, paid_at: new Date().toISOString() })
    .eq("id", orderId)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!order) return false;
  const socialCount: number = order.social_count ?? 0;
  const backlinkCount: number = order.backlink_count ?? 0;

  const liveRows = async () => {
    const q = (cols: string) => admin.from("directory_submissions").select(cols).eq("user_id", order.user_id).eq("status", "live").limit(2000);
    let res = await q("directory_id, product_id");
    if (res.error?.code === "42703") res = await q("directory_id"); // before migration 0031
    return ((res.data ?? []) as unknown as { directory_id: string; product_id?: string | null }[]).map((r) => ({ directory: r.directory_id, productId: r.product_id ?? null }));
  };
  const [{ data: dirs }, live, { count: productCount }] = await Promise.all([
    admin.from("directories").select("id").eq("is_active", true).order("sort_order", { ascending: true }).order("name", { ascending: true }).limit(1000),
    liveRows(),
    admin.from("products").select("id", { count: "exact", head: true }).eq("maker_id", order.user_id).neq("status", "rejected"),
  ]);
  // Same rule as the checkout preview: skip what's already live for this product and what the maker dropped (0032).
  const picks = queueDirectories(
    (dirs ?? []).map((d) => d.id as string),
    (order.skipped_directories as string[] | undefined) ?? [],
    alreadyLive(live, (order.product_id as string | null | undefined) ?? null, productCount ?? 0),
    order.directory_count,
  ).map((id) => ({ id }));
  if (picks.length) {
    const { error: itemsErr } = await admin
      .from("directory_order_items")
      .upsert(picks.map((d) => ({ order_id: order.id, directory_id: d.id })), { onConflict: "order_id,directory_id", ignoreDuplicates: true });
    if (itemsErr) console.error("[directory-order.items]", itemsErr.code, itemsErr.message); // admin can still add them by hand
  }

  if (socialCount + backlinkCount > 0) {
    const { data: targets } = await admin.from("growth_targets").select("id, kind, name").eq("is_active", true).order("sort_order", { ascending: true }).limit(300);
    const pick = (kind: "social" | "backlink", count: number) => {
      const pool = (targets ?? []).filter((t) => t.kind === kind);
      // Named targets first; any extra slots are open tasks the admin assigns later.
      return Array.from({ length: count }, (_, i) =>
        pool[i] ? { order_id: order.id, kind, target_id: pool[i].id, label: pool[i].name } : { order_id: order.id, kind, target_id: null, label: `${kind === "social" ? "Social profile" : "Backlink"} ${i + 1}` },
      );
    };
    const { error: taskErr } = await admin.from("directory_order_tasks").insert([...pick("social", socialCount), ...pick("backlink", backlinkCount)]);
    if (taskErr) console.error("[directory-order.tasks]", taskErr.code, taskErr.message);
  }

  const parts = planParts({ directory_count: order.directory_count, social_count: socialCount, backlink_count: backlinkCount }).join(", ");
  const vars = {
    PRODUCT: order.product_name,
    PLAN: order.plan_name,
    COUNT: parts,
    DAYS: String(order.delivery_days),
    PRICE: formatMoney(order.amount_cents, order.currency),
    ORDER_ID: order.id,
    ORDER_URL: `/dashboard/orders/${order.id}`,
  };
  await notifyUser(
    order.user_id,
    { kind: "payment", title: `We're on it: ${order.product_name}`, body: `${order.plan_name}: ${parts} within ${order.delivery_days} days.`, link: `/dashboard/orders/${order.id}` },
    { template: "receipt-directory", vars, key: `receipt-dir-${order.id}` },
  );
  alertAdmin("admin-directory-order", { ...vars, ADMIN_URL: `/admin/directories/orders/${order.id}` }, `admin-dir-${order.id}`);
  revalidatePath("/admin/directories/orders");
  return true;
}
