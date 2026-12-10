import "server-only";
import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { publicDb } from "@/lib/supabase/public";
import { TAGS, productTag } from "@/lib/cache-tags";
import { todayUTC } from "@/lib/format";
import type { Category, CommentRow, ProductCardData, ProductDetail, ProductStatus } from "@/lib/types";

/** Shared column list so every card query returns the same shape. */
const CARD_COLUMNS =
  "id, slug, name, tagline, logo_url, upvote_count, comment_count, launch_date, category:categories(slug, name)";

/** Categories change only when an admin edits them: cache for everyone. */
export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("catalog");
  const { data, error } = await publicDb.from("categories").select("id, slug, name").order("name");
  if (error) throw error;
  return data ?? [];
}

type LaunchOpts = { date?: string; categorySlug?: string; limit?: number };

/** Approved products, best first. `date` limits to one launch day (YYYY-MM-DD). Cached for everyone. */
export async function getLaunches(opts: LaunchOpts = {}): Promise<ProductCardData[]> {
  "use cache";
  cacheTag(TAGS.board);
  cacheLife("board");
  // Inputs become cache keys: only known categories / real dates, so URLs can't mint unbounded entries.
  if (opts.categorySlug && !(await getCategories()).some((c) => c.slug === opts.categorySlug)) return [];
  if (opts.date && !/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) return [];
  const today = todayUTC();
  const date = opts.date ?? null;
  const categorySlug = opts.categorySlug ?? null;
  const limit = Math.min(opts.limit ?? 30, 100);
  const cols = categorySlug ? CARD_COLUMNS.replace("categories(", "categories!inner(") : CARD_COLUMNS;
  const run = (select: string) => {
    let q = publicDb
      .from("products")
      .select(select)
      .eq("status", "approved")
      .lte("launch_date", today); // scheduled launches stay hidden until their day
    if (date) q = q.eq("launch_date", date);
    if (categorySlug) q = q.eq("categories.slug", categorySlug);
    return q
      .order("launch_date", { ascending: false, nullsFirst: false })
      .order("upvote_count", { ascending: false })
      .limit(limit);
  };
  let res = await run(`${cols}, is_premium`);
  if (res.error?.code === "42703") res = await run(cols); // before migration 0009
  if (res.error) throw res.error;
  return (res.data ?? []) as unknown as ProductCardData[];
}

const DETAIL_EXTRA =
  "problem, audience, features, pricing_model, pricing_note, platforms, tags, video_url, x_url, linkedin_url, github_url, maker_comment, preferred_launch_date";

const DETAIL_BASE = `${CARD_COLUMNS}, description, website_url, status, maker_id, created_at, review_note,
       maker:profiles!products_maker_id_fkey(id, full_name, username, avatar_url)`;

/** Either the cookie-less public client (cacheable) or the visitor's RLS client. */
export type Db = typeof publicDb;
const rlsDb = async () => (await createClient()) as unknown as Db;

/** One product by slug. Newest schema first; falls back if migrations 0009 / 0007 aren't applied yet. */
export async function selectProduct(db: Db, slug: string, approvedOnly: boolean) {
  const run = (cols: string) => {
    const q = db.from("products").select(cols).eq("slug", slug);
    return (approvedOnly ? q.eq("status", "approved") : q).maybeSingle();
  };
  let res = await run(`${DETAIL_BASE}, ${DETAIL_EXTRA}, is_premium`);
  if (res.error?.code === "42703") res = await run(`${DETAIL_BASE}, ${DETAIL_EXTRA}`);
  if (res.error?.code === "42703") res = await run(DETAIL_BASE);
  if (res.error) throw res.error;
  return res.data as unknown as ProductDetail | null;
}

/**
 * Live products come from the shared cache (same data for every visitor); edits, comments,
 * reviews and moderation clear it via revalidateProduct(), votes and payments via the board tag.
 * Anything not live (pending, rejected, awaiting a plan) is read through RLS, so only its
 * maker and admins ever see it.
 */
/** A live product, the same for every visitor. */
async function getLiveProduct(slug: string) {
  "use cache";
  cacheTag(TAGS.board, productTag(slug));
  cacheLife("board");
  return selectProduct(publicDb, slug, true);
}

export const getProductBySlug = cache(async (slug: string) => {
  const live = await getLiveProduct(slug);
  if (live) return live;
  return selectProduct((await createClient()) as unknown as typeof publicDb, slug, false);
});

/** Screenshots of a product the current user can see (RLS), looked up by slug in one round trip. */
export async function getMediaBySlug(slug: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_media")
    .select("id, url, position, product:products!inner(slug)")
    .eq("product.slug", slug)
    .order("position");
  if (error && error.code !== "42P01") console.error("[media]", error.message);
  return (data ?? []).map(({ id, url, position }) => ({ id, url, position })) as MediaRow[];
}

export async function getComments(productId: string, db?: Db) {
  const supabase = db ?? (await rlsDb());
  const { data, error } = await supabase
    .from("comments")
    .select("id, body, created_at, user_id, author:profiles!comments_user_id_fkey(full_name, username, avatar_url)")
    .eq("product_id", productId)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as unknown as CommentRow[];
}

/** Which of these products has the current user upvoted? */
export async function getUpvotedIds(userId: string | undefined, productIds: string[]): Promise<Set<string>> {
  if (!userId || productIds.length === 0) return new Set();
  const supabase = await createClient();
  const { data } = await supabase
    .from("upvotes")
    .select("product_id")
    .eq("user_id", userId)
    .in("product_id", productIds);
  return new Set((data ?? []).map((r) => r.product_id as string));
}

export async function getMyProducts(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, slug, name, tagline, logo_url, status, upvote_count, comment_count, launch_date, created_at")
    .eq("maker_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as (ProductCardData & { status: ProductStatus; created_at: string })[];
}

export async function getPendingProducts() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(`${CARD_COLUMNS}, website_url, description, created_at, maker:profiles!products_maker_id_fkey(full_name)`)
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as unknown as (ProductDetail & { maker: { full_name: string | null } | null })[];
}

/** Escape LIKE wildcards and strip PostgREST filter syntax so user input can't alter the query. */
function sanitizeSearch(q: string) {
  return q.replace(/[%_\\]/g, (c) => `\\${c}`).replace(/[(),."']/g, " ").trim().slice(0, 80);
}

export async function searchProducts(query: string) {
  const term = sanitizeSearch(query);
  if (term.length < 2) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(CARD_COLUMNS)
    .eq("status", "approved")
    .or(`name.ilike.%${term}%,tagline.ilike.%${term}%`)
    .order("upvote_count", { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as unknown as ProductCardData[];
}

export type PublicProfile = {
  id: string;
  username: string | null;
  full_name: string | null;
  bio: string | null;
  website: string | null;
  avatar_url: string | null;
  created_at: string;
  // Founder fields (migration 0012); absent on older databases.
  headline?: string | null;
  location?: string | null;
  x_url?: string | null;
  linkedin_url?: string | null;
  github_url?: string | null;
};

const PROFILE_BASE = "id, username, full_name, bio, website, avatar_url, created_at";
const PROFILE_EXTRA = "headline, location, x_url, linkedin_url, github_url";

export async function selectProfile(col: "id" | "username", value: string, db?: Db) {
  const supabase = db ?? (await rlsDb());
  let res = await supabase.from("profiles").select(`${PROFILE_BASE}, ${PROFILE_EXTRA}`).eq(col, value).maybeSingle();
  if (res.error?.code === "42703") res = await supabase.from("profiles").select(PROFILE_BASE).eq(col, value).maybeSingle();
  return (res.data as PublicProfile | null) ?? null;
}

export const getMyProfile = cache(async (userId: string) => selectProfile("id", userId));

export const getProfileById = cache(async (id: string) => selectProfile("id", id));

export const getProfileByUsername = cache(async (username: string) => {
  if (!/^[a-z0-9_]{3,30}$/.test(username)) return null;
  return selectProfile("username", username);
});

/** Top-3 weekly finishes for these products (finished weeks only). [] before migration 0012. */
export async function getWeeklyAwards(productIds: string[], db?: Db) {
  if (productIds.length === 0) return [];
  const supabase = db ?? (await rlsDb());
  const { data, error } = await supabase.rpc("weekly_awards", { p_product_ids: productIds });
  if (error) return [];
  return (data ?? []) as { product_id: string; iso_week: string; rank: number }[];
}

/** Latest public comments by a user, with the product they're on. */
export async function getCommentsByUser(userId: string, limit = 5, db?: Db) {
  const supabase = db ?? (await rlsDb());
  const { data } = await supabase
    .from("comments")
    .select("id, body, created_at, product:products!inner(slug, name, logo_url, status)")
    .eq("user_id", userId)
    .eq("products.status", "approved")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as unknown as { id: number; body: string; created_at: string; product: { slug: string; name: string; logo_url: string | null } }[];
}

export async function getApprovedByMaker(makerId: string, db?: Db) {
  const supabase = db ?? (await rlsDb());
  const { data, error } = await supabase
    .from("products")
    .select(CARD_COLUMNS)
    .eq("maker_id", makerId)
    .eq("status", "approved")
    .order("upvote_count", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as unknown as ProductCardData[];
}

/** For the sitemap. */
export async function getAllApprovedSlugs() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("slug, updated_at")
    .eq("status", "approved")
    .order("updated_at", { ascending: false })
    .limit(5000);
  return (data ?? []) as { slug: string; updated_at: string }[];
}

/**
 * Cached per request: header, dashboard shell and pages all need it, so it is ONE query.
 * Also carries onboarded_at so the dashboard gate needs no extra round trip.
 */
export const getProfileRole = cache(async (userId: string) => {
  const supabase = await createClient();
  let res = await supabase.from("profiles").select("role, full_name, onboarded_at").eq("id", userId).maybeSingle();
  if (res.error?.code === "42703") res = await supabase.from("profiles").select("role, full_name").eq("id", userId).maybeSingle(); // before migration 0006
  return res.data as { role: "user" | "maker" | "admin"; full_name: string | null; onboarded_at?: string | null } | null;
});

export type OnboardingProfile = {
  full_name: string | null;
  username: string | null;
  bio: string | null;
  persona: "maker" | "explorer" | "both" | null;
  interests: string[];
  onboarded_at: string | null;
};

/** Onboarding state. Returns null fields (not an error) if migration 0006 isn't applied yet. */
export const getOnboarding = cache(async (userId: string): Promise<OnboardingProfile | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("full_name, username, bio, persona, interests, onboarded_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    if (error.code === "42703") return null; // column missing: treat as onboarded
    throw error;
  }
  return data as OnboardingProfile | null;
});

export type ReviewRow = {
  id: string;
  rating: number;
  body: string | null;
  created_at: string;
  user_id: string;
  author: { full_name: string | null; username: string | null } | null;
};
export type MediaRow = { id: string; url: string; position: number };

/** Reviews + screenshots. Empty (not an error) if migration 0006 isn't applied yet. */
export async function getProductExtras(productId: string, db?: Db) {
  const supabase = db ?? (await rlsDb());
  const [reviews, media] = await Promise.all([
    supabase
      .from("reviews")
      .select("id, rating, body, created_at, user_id, author:profiles!reviews_user_id_fkey(full_name, username)")
      .eq("product_id", productId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("product_media").select("id, url, position").eq("product_id", productId).order("position"),
  ]);
  if (reviews.error && reviews.error.code !== "42P01") console.error("[reviews]", reviews.error.message);
  return {
    reviews: (reviews.data ?? []) as unknown as ReviewRow[],
    media: (media.data ?? []) as MediaRow[],
  };
}

/** Same-category products (falls back to top products) for "Similar products". Never throws. */
/** Top products per category, shared by every product page in that category. */
async function topInCategory(categorySlug: string | null, size: number): Promise<ProductCardData[]> {
  "use cache";
  cacheTag(TAGS.board);
  cacheLife("catalog");
  const today = todayUTC();
  let q = publicDb
    .from("products")
    .select(categorySlug ? CARD_COLUMNS.replace("categories(", "categories!inner(") : CARD_COLUMNS)
    .eq("status", "approved")
    .lte("launch_date", today);
  if (categorySlug) q = q.eq("categories.slug", categorySlug);
  const { data, error } = await q.order("upvote_count", { ascending: false }).limit(size);
  if (error) throw error;
  return (data ?? []) as unknown as ProductCardData[];
}

export async function getSimilarProducts(productId: string, categorySlug: string | null | undefined, limit = 4) {
  // Fetch one extra so the current product can be dropped without a per-product cache entry.
  const top = await topInCategory(categorySlug ?? null, limit + 1).catch(() => []);
  return top.filter((p) => p.id !== productId).slice(0, limit);
}


/**
 * Product ids the signed-in user has upvoted (PK index scan on user_id). Seeds the client viewer
 * store so CDN-cached pages can show the right upvote state without per-page queries.
 */
export async function getMyUpvotedIds(userId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("upvotes").select("product_id").eq("user_id", userId).limit(2000);
  return (data ?? []).map((r) => r.product_id as string);
}
