import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicDb } from "@/lib/supabase/public";
import { TAGS } from "@/lib/cache-tags";
import { todayUTC } from "@/lib/format";
import type { ProductCardData } from "@/lib/types";

const CARD = "id, slug, name, tagline, logo_url, upvote_count, comment_count, launch_date, category:categories(slug, name)";

/**
 * Site-wide counters (sidebar + pricing). Exact counts scan whole tables, so they're computed at most
 * once per cache lifetime for everyone instead of on every page view. Real numbers only.
 */
export async function getPublicStats() {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("catalog");
  const today = todayUTC();
  const head = { count: "exact" as const, head: true };
  const [products, upvotes, members, launching] = await Promise.all([
    publicDb.from("products").select("id", head).eq("status", "approved"),
    publicDb.from("upvotes").select("product_id", head),
    publicDb.from("profiles").select("id", head),
    publicDb.from("products").select("id", head).eq("status", "approved").eq("launch_date", today),
  ]);
  return {
    products: products.count ?? 0,
    upvotes: upvotes.count ?? 0,
    members: members.count ?? 0,
    today: launching.count ?? 0,
  };
}

export type CategoryWithCount = { id: number; slug: string; name: string; count: number };

export async function getCategoriesWithCounts(): Promise<CategoryWithCount[]> {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("catalog");
  const { data, error } = await publicDb
    .from("categories")
    .select("id, slug, name, products(count)")
    .eq("products.status", "approved")
    .order("name");
  if (error) throw error;
  return ((data ?? []) as unknown as { id: number; slug: string; name: string; products: { count: number }[] }[]).map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    count: c.products?.[0]?.count ?? 0,
  }));
}

/** Approved products scheduled for a future launch date. */
export async function getUpcoming(limit = 4): Promise<ProductCardData[]> {
  "use cache";
  cacheTag(TAGS.board);
  cacheLife("catalog");
  const today = todayUTC();
  const { data, error } = await publicDb
    .from("products")
    .select(CARD)
    .eq("status", "approved")
    .gt("launch_date", today)
    .order("launch_date", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as ProductCardData[];
}
