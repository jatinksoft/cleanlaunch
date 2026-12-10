import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { publicDb } from "@/lib/supabase/public";
import type { ProductCardData, ProductStatus } from "@/lib/types";

export type MakerProduct = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  logo_url: string | null;
  status: ProductStatus;
  featured: boolean;
  launch_date: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  submitted_at: string;
  created_at: string;
  upvote_count: number;
  comment_count: number;
  view_count: number;
  click_count: number;
};

export async function getMakerProducts(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      "id, slug, name, tagline, logo_url, status, featured, launch_date, review_note, reviewed_at, submitted_at, created_at, upvote_count, comment_count, view_count, click_count",
    )
    .eq("maker_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as MakerProduct[];
}

/** Daily views + clicks for the maker's products over the last `days` days (RLS: owner only). */
export async function getMakerTraffic(productIds: string[], days = 14) {
  const empty = Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.now() - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day: d, views: 0, clicks: 0 };
  });
  if (productIds.length === 0) return empty;

  const supabase = await createClient();
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data } = await supabase
    .from("product_events")
    .select("kind, created_at")
    .in("product_id", productIds)
    .gte("created_at", since)
    .limit(20000);

  const byDay = new Map(empty.map((d) => [d.day, d]));
  for (const e of data ?? []) {
    const bucket = byDay.get((e.created_at as string).slice(0, 10));
    if (bucket) bucket[e.kind === "click" ? "clicks" : "views"]++;
  }
  return empty;
}

export type Notification = {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export async function getNotifications(userId: string, limit = 50) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, title, body, link, read_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as Notification[];
}

/** Cached per request: header bell + dashboard sidebar both show it. */
export const getUnreadCount = cache(async (userId: string) => {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  return count ?? 0;
});

export async function getUpvotedProducts(userId: string, db?: typeof publicDb) {
  const supabase = db ?? ((await createClient()) as unknown as typeof publicDb);
  const { data, error } = await supabase
    .from("upvotes")
    .select(
      "created_at, product:products(id, slug, name, tagline, logo_url, upvote_count, comment_count, launch_date, category:categories(slug, name))",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? [])
    .map((r) => r.product as unknown as ProductCardData | null)
    .filter((p): p is ProductCardData => p !== null);
}

export type AnalyticsDay = { day: string; impressions: number; views: number; clicks: number; ad_impressions: number; ad_clicks: number };

/** Daily report for one product (owner or admin; enforced in the database). null = no access / migration missing. */
export async function getProductAnalytics(productId: string, days: number): Promise<AnalyticsDay[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("product_analytics", { p_product_id: productId, p_days: days });
  if (error) {
    if (error.code !== "42501" && error.code !== "PGRST202") console.error("[analytics]", error.code, error.message);
    return null;
  }
  return ((data ?? []) as AnalyticsDay[]).map((d) => ({
    day: String(d.day).slice(0, 10),
    impressions: Number(d.impressions), views: Number(d.views), clicks: Number(d.clicks),
    ad_impressions: Number(d.ad_impressions), ad_clicks: Number(d.ad_clicks),
  }));
}
