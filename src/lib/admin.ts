import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { createClient } from "@/lib/supabase/server";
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
  const products = await supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "pending");
  return { pendingProducts: products.count ?? 0 };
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
