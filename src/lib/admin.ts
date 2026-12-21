import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
import type { AdminDirectoryPlan, GrowthTarget, ItemStatus, OrderStatus, TaskKind, TaskStatus } from "@/lib/directory-service";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentWeek } from "@/lib/weeks";
import type { PayMethod } from "@/lib/pricing";
import { DIRECTORY_COLUMNS, type AdminDirectory } from "@/lib/directories";
import type { ProductStatus, UserRole } from "@/lib/types";

/** Gate for every admin page/action. 404 (not 403) so the console's existence isn't revealed. */
export async function requireAdmin(next = "/admin") {
  const user = await requireUser(next);
  const profile = await getProfileRole(user.id);
  if (profile?.role !== "admin") notFound();
  return user;
}

export type AdminStats = {
  users_total: number;
  users_7d: number;
  users_confirmed: number;
  users_banned: number;
  products: Partial<Record<ProductStatus, number>>;
  products_7d: number;
  upvotes_total: number;
  upvotes_7d: number;
  comments_total: number;
  comments_7d: number;
  premium_total?: number;
  revenue_30d?: number;
  ads_booked?: number;
  views_7d: number;
  clicks_7d: number;
  daily: { day: string; signups: number; products: number; upvotes: number }[];
};

export const getAdminStats = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_stats");
  if (error) throw error;
  return data as AdminStats;
});

export type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string | null;
  website_url: string;
  logo_url: string | null;
  status: ProductStatus;
  featured: boolean;
  launch_date: string | null;
  submitted_at: string;
  created_at: string;
  reviewed_at: string | null;
  review_note: string | null;
  upvote_count: number;
  comment_count: number;
  view_count: number;
  click_count: number;
  maker_id: string;
  maker: { full_name: string | null; username: string | null; banned: boolean } | null;
  category: { name: string; slug: string } | null;
};

const ADMIN_PRODUCT_COLUMNS = `id, slug, name, tagline, description, website_url, logo_url, status, featured, launch_date,
  submitted_at, created_at, reviewed_at, review_note, upvote_count, comment_count, view_count, click_count, maker_id,
  maker:profiles!products_maker_id_fkey(full_name, username, banned), category:categories(name, slug)`;

export async function getReviewQueue() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(ADMIN_PRODUCT_COLUMNS)
    .eq("status", "pending")
    .order("submitted_at", { ascending: true }) // oldest first = fair queue
    .limit(200);
  if (error) throw error;
  return (data ?? []) as unknown as AdminProduct[];
}

export async function getAdminProduct(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").select(ADMIN_PRODUCT_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as unknown as AdminProduct | null;
}

/** Other products by the same maker: context for the reviewer (spam patterns, repeat makers). */
export async function getMakerHistory(makerId: string, excludeId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("id, name, status, created_at")
    .eq("maker_id", makerId)
    .neq("id", excludeId)
    .order("created_at", { ascending: false })
    .limit(10);
  return (data ?? []) as { id: string; name: string; status: ProductStatus; created_at: string }[];
}

export async function getNextInQueue(afterSubmittedAt: string, excludeId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("id")
    .eq("status", "pending")
    .neq("id", excludeId)
    .gte("submitted_at", afterSubmittedAt)
    .order("submitted_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

export async function getAdminProducts(opts: { status?: string; q?: string; page?: number }) {
  const PAGE = 25;
  const page = Math.max(1, opts.page ?? 1);
  const supabase = await createClient();
  let query = supabase.from("products").select(ADMIN_PRODUCT_COLUMNS, { count: "exact" });

  const statuses: ProductStatus[] = ["draft", "pending", "changes_requested", "awaiting_plan", "approved", "rejected"];
  if (opts.status === "featured") query = query.eq("featured", true);
  else if (opts.status && statuses.includes(opts.status as ProductStatus)) query = query.eq("status", opts.status);

  const q = opts.q?.replace(/[%_\\(),."']/g, " ").trim().slice(0, 60);
  if (q) query = query.or(`name.ilike.%${q}%,tagline.ilike.%${q}%`);

  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (error) throw error;
  return { rows: (data ?? []) as unknown as AdminProduct[], total: count ?? 0, page, pageSize: PAGE };
}

export type AdminUser = {
  id: string;
  email: string;
  full_name: string | null;
  username: string | null;
  role: UserRole;
  banned: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  product_count: number;
};

export async function getAdminUsers(opts: { q?: string; page?: number }) {
  const PAGE = 50;
  const page = Math.max(1, opts.page ?? 1);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users", {
    p_search: opts.q?.slice(0, 80) ?? null,
    p_limit: PAGE + 1, // fetch one extra to know if there's a next page
    p_offset: (page - 1) * PAGE,
  });
  if (error) throw error;
  const rows = (data ?? []) as AdminUser[];
  return { rows: rows.slice(0, PAGE), hasNext: rows.length > PAGE, page };
}

export type AuditEntry = {
  id: number;
  action: string;
  target_type: string;
  target_id: string;
  target_label: string | null;
  note: string | null;
  created_at: string;
  admin: { full_name: string | null } | null;
};

export async function getAuditLog(limit = 100) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("admin_actions")
    .select("id, action, target_type, target_id, target_label, note, created_at, admin:profiles!admin_actions_admin_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as AuditEntry[];
}

/** Sidebar badge counts. */
export const getAdminCounts = cache(async () => {
  const supabase = await createClient();
  const [products, orders] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("directory_orders").select("id", { count: "exact", head: true }).in("status", ["paid", "in_progress"]),
  ]);
  return { pendingProducts: products.count ?? 0, openOrders: orders.error ? 0 : orders.count ?? 0 };
});

export type ListingDetails = {
  problem: string | null; audience: string | null; features: string[]; pricing_model: string | null; pricing_note: string | null;
  platforms: string[]; tags: string[]; video_url: string | null; x_url: string | null; linkedin_url: string | null;
  github_url: string | null; maker_comment: string | null; preferred_launch_date: string | null;
};

/** Wizard fields for the reviewer. Null if migration 0007 isn't applied yet. */
export async function getListingDetails(id: string): Promise<ListingDetails | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("problem, audience, features, pricing_model, pricing_note, platforms, tags, video_url, x_url, linkedin_url, github_url, maker_comment, preferred_launch_date")
    .eq("id", id)
    .maybeSingle();
  if (error) return null;
  return data as ListingDetails | null;
}

export type PackageProduct = {
  id: string; slug: string; name: string; logo_url: string | null; status: ProductStatus;
  is_premium: boolean; premium_since: string | null;
  ads: { id: string; placement: "feed" | "sidebar"; iso_week: string; status: "reserved" | "active" }[];
};
export type PackagePayment = {
  id: string; kind: "premium" | "ad_feed" | "ad_sidebar"; weeks: string[]; amount_cents: number; currency: string;
  status: string; provider: string | null; method?: PayMethod | null; note?: string | null; created_at: string; product: { name: string; slug: string } | null;
};

/** One maker's packages for /admin/packages: products + current/upcoming ad weeks + history, in one parallel round. */
export async function getUserPackages(userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
  const supabase = await createClient(); // RLS: admins read every row
  const [profile, products, ads, payments, auth] = await Promise.all([
    supabase.from("profiles").select("id, full_name, username, banned").eq("id", userId).maybeSingle(),
    supabase
      .from("products")
      .select("id, slug, name, logo_url, status, is_premium, premium_since")
      .eq("maker_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("ad_slots")
      .select("id, placement, iso_week, status, product_id, product:products!inner(maker_id)")
      .eq("product.maker_id", userId)
      .gte("iso_week", currentWeek())
      .order("iso_week"),
    supabase
      .from("payments")
      .select("*, product:products(name, slug)") // * so the page still loads before migration 0023 adds method + note
      .eq("user_id", userId)
      .neq("status", "failed")
      .order("created_at", { ascending: false })
      .limit(30),
    createAdminClient().auth.admin.getUserById(userId),
  ]);
  if (!profile.data) return null;
  for (const [name, res] of [["products", products], ["ads", ads], ["payments", payments]] as const) {
    if (res.error) console.error(`[packages:${name}]`, res.error.code, res.error.message);
  }
  const slots = (ads.data ?? []) as unknown as (PackageProduct["ads"][number] & { product_id: string })[];
  return {
    user: { ...(profile.data as { id: string; full_name: string | null; username: string | null; banned: boolean }), email: auth.data.user?.email ?? null },
    products: ((products.data ?? []) as unknown as Omit<PackageProduct, "ads">[]).map((p) => ({
      ...p,
      is_premium: !!p.is_premium,
      ads: slots.filter((s) => s.product_id === p.id),
    })) as PackageProduct[],
    payments: (payments.data ?? []) as unknown as PackagePayment[],
  };
}

/** Every booked ad week from now on, as "feed:2026-W51" keys, for the assign form. */
export async function getBookedAdWeeks() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ad_slots").select("placement, iso_week").gte("iso_week", currentWeek());
  if (error) throw error;
  return (data ?? []).map((s) => `${s.placement}:${s.iso_week}`);
}

/** Every directory (hidden ones too) with how many makers track it. RLS: admins read all rows. */
export async function getAdminDirectories(): Promise<{ rows: AdminDirectory[]; missing: boolean }> {
  const supabase = await createClient();
  const query = (columns: string) =>
    supabase
      .from("directories")
      .select(`${columns}, is_active, sort_order, updated_at, directory_submissions(count)`)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true })
      .limit(1000);
  let { data, error } = await query(DIRECTORY_COLUMNS);
  // Before migration 0023 there is no link_type column: still list the directories.
  if (error?.code === "42703") ({ data, error } = await query(DIRECTORY_COLUMNS.replace(", link_type", "")));
  if (error) {
    const missing = error.code === "42P01" || error.code === "PGRST205";
    if (!missing) console.error("[admin.directories]", error.code, error.message);
    return { rows: [], missing };
  }
  type Row = Omit<AdminDirectory, "submissions"> & { directory_submissions: { count: number }[] | null };
  const rows = ((data ?? []) as unknown as Row[]).map(({ directory_submissions, ...d }) => ({
    ...d,
    link_type: d.link_type ?? null,
    submissions: directory_submissions?.[0]?.count ?? 0,
  }));
  return { rows, missing: false };
}

export type AdminOrderTask = { id: string; kind: TaskKind; label: string; status: TaskStatus; result_url: string | null; link_type: "dofollow" | "nofollow" | null };
export type AdminDirectoryOrder = {
  id: string; user_id: string; plan_name: string; directory_count: number; social_count: number; backlink_count: number; delivery_days: number;
  amount_cents: number; currency: string; status: OrderStatus; product_name: string; product_url: string; tagline: string; description: string;
  contact_email: string; notes: string | null; admin_note: string | null; skipped_directories?: string[]; paid_at: string | null; created_at: string;
  directory_order_items: { directory_id: string; status: ItemStatus; listing_url: string | null; directories: { name: string; url: string } | null }[];
  directory_order_tasks: AdminOrderTask[];
};

const ORDER_BASE = "*, directory_order_items(directory_id, status, listing_url, directories(name, url))";

// Done-for-you admin reads (RLS: admins read all). `missing` = migration 0026 not run; `v1` = 0026 without 0027.
/** Packages and the social/backlink targets they draw from (/admin/directories/packages). */
export async function getAdminDirectoryPackages() {
  const supabase = await createClient();
  const [plans, targets] = await Promise.all([
    supabase.from("directory_plans").select("*").order("sort_order").order("price_cents"),
    supabase.from("growth_targets").select("id, kind, name, url, note, is_active, sort_order").order("kind").order("sort_order").order("name"),
  ]);
  if (plans.error) console.error("[admin.directory-plans]", plans.error.code, plans.error.message);
  return {
    missing: plans.error?.code === "42P01" || plans.error?.code === "PGRST205",
    v1: Boolean(targets.error), // before migration 0027
    plans: ((plans.data ?? []) as AdminDirectoryPlan[]).map((p) => ({ ...p, social_count: p.social_count ?? 0, backlink_count: p.backlink_count ?? 0 })),
    targets: (targets.data ?? []) as GrowthTarget[],
  };
}

/** Paid orders with their directories and tasks, plus the id/name list for "add a directory" (/admin/directories/orders). */
export async function getAdminDirectoryOrders() {
  const supabase = await createClient();
  const orders = (withTasks: boolean) =>
    supabase.from("directory_orders")
      .select(withTasks ? `${ORDER_BASE}, directory_order_tasks(id, kind, label, status, result_url, link_type)` : ORDER_BASE)
      .not("status", "in", "(pending,failed)")
      .order("paid_at", { ascending: false, nullsFirst: false })
      .limit(100);
  const [first, dirs] = await Promise.all([
    orders(true),
    supabase.from("directories").select("id, name").order("name").limit(1000),
  ]);
  const list = first.error ? await orders(false) : first; // no tasks table before migration 0027
  if (list.error) console.error("[admin.directory-orders]", list.error.code, list.error.message);
  return {
    missing: list.error?.code === "42P01" || list.error?.code === "PGRST205",
    v1: Boolean(first.error), // no social/backlink tasks before migration 0027
    directories: (dirs.data ?? []) as { id: string; name: string }[],
    orders: ((list.data ?? []) as unknown as AdminDirectoryOrder[]).map((o) => ({ ...o, social_count: o.social_count ?? 0, backlink_count: o.backlink_count ?? 0, directory_order_tasks: o.directory_order_tasks ?? [] })),
  };
}

/** One order with its directories and tasks, plus the id/name list for "add a directory" (/admin/directories/orders/[id]). */
export async function getAdminDirectoryOrder(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const one = (withTasks: boolean) =>
    supabase.from("directory_orders")
      .select(withTasks ? `${ORDER_BASE}, directory_order_tasks(id, kind, label, status, result_url, link_type)` : ORDER_BASE)
      .eq("id", id)
      .maybeSingle();
  const [first, dirs] = await Promise.all([one(true), supabase.from("directories").select("id, name").order("name").limit(1000)]);
  const res = first.error ? await one(false) : first; // no tasks table before migration 0027
  if (res.error || !res.data) return null;
  const o = res.data as unknown as AdminDirectoryOrder;
  return {
    v1: Boolean(first.error),
    directories: (dirs.data ?? []) as { id: string; name: string }[],
    order: { ...o, social_count: o.social_count ?? 0, backlink_count: o.backlink_count ?? 0, directory_order_tasks: o.directory_order_tasks ?? [] },
  };
}
