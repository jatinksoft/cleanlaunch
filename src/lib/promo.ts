import "server-only";
import { unstable_cache } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { publicDb } from "@/lib/supabase/public";
import { TAGS, TTL } from "@/lib/cache-tags";
import { todayUTC } from "@/lib/format";
import type { ProductCardData } from "@/lib/types";
import { currentWeek, weekRange, shiftWeek } from "@/lib/weeks";

const CARD = "id, slug, name, tagline, logo_url, upvote_count, comment_count, launch_date, is_premium, category:categories(slug, name)";
const CARD_LEGACY = "id, slug, name, tagline, logo_url, upvote_count, comment_count, launch_date, category:categories(slug, name)";

export type FeedProduct = ProductCardData & { is_premium?: boolean };
export type AdProduct = { id: string; slug: string; name: string; tagline: string; logo_url: string | null; website_url: string };

const BOARD_SIZE = 50; // one cached query serves every caller (home shows 30, the shell counts up to 50)

/**
 * Shared, cached board query. Keyed by (from, until) so the entry rolls over by itself when a new
 * day unlocks scheduled launches. Upvotes call updateTag(TAGS.board); TTL is only a safety net.
 */
const boardQuery = unstable_cache(
  async (from: string, until: string): Promise<FeedProduct[]> => {
    const run = (cols: string, premiumFirst: boolean) => {
      let q = publicDb.from("products").select(cols).eq("status", "approved").gte("launch_date", from).lte("launch_date", until);
      if (premiumFirst) q = q.order("is_premium", { ascending: false });
      return q.order("upvote_count", { ascending: false }).order("launch_date", { ascending: false }).limit(BOARD_SIZE);
    };
    let { data, error } = await run(CARD, true);
    if (error?.code === "42703") ({ data, error } = await run(CARD_LEGACY, false)); // before migration 0009
    if (error) throw error;
    return (data ?? []) as unknown as FeedProduct[];
  },
  ["board:v1"],
  { tags: [TAGS.board], revalidate: TTL.board },
);

/** Launch board for one ISO week: Premium first, then by upvotes. */
export async function getWeekBoard(week: string, limit = 30): Promise<FeedProduct[]> {
  const [from, to] = weekRange(week);
  const today = todayUTC();
  const until = to < today ? to : today; // scheduled launches stay hidden until their day
  const board = await boardQuery(from, until);
  return board.slice(0, limit);
}

/** Last week's top 5 for the sidebar. */
export function getLastWeeksBest() {
  return getWeekBoard(shiftWeek(currentWeek(), -1), 5);
}

const adQuery = unstable_cache(
  async (placement: "feed" | "sidebar", week: string): Promise<AdProduct | null> => {
    const { data, error } = await publicDb
      .from("ad_slots")
      .select("product:products(id, slug, name, tagline, logo_url, website_url)")
      .eq("placement", placement)
      .eq("iso_week", week)
      .eq("status", "active")
      .maybeSingle();
    if (error) throw error; // not cached: the next request retries
    return (data?.product as unknown as AdProduct) ?? null;
  },
  ["ad:v1"],
  { tags: [TAGS.ads], revalidate: TTL.ads },
);

/** The paid ad for a placement this week, or null (then we show "Your ad here"). */
export async function getActiveAd(placement: "feed" | "sidebar", week = currentWeek()): Promise<AdProduct | null> {
  return adQuery(placement, week).catch(() => null);
}

/** Weeks already booked (reserved or active) for a placement, for the booking UI. */
export async function getTakenWeeks(placement: "feed" | "sidebar", weeks: string[]): Promise<Set<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ad_slots").select("iso_week").eq("placement", placement).in("iso_week", weeks);
  return new Set(error ? [] : (data ?? []).map((r) => r.iso_week as string));
}

/** The signed-in maker's approved products, for upgrade / ad pickers. */
/** The maker's approved products: live ones, plus ones approved but waiting for a plan (Premium publishes them). */
export async function getMyApprovedProducts(userId: string) {
  const supabase = await createClient();
  const q = (cols: string) => supabase.from("products").select(cols).eq("maker_id", userId).in("status", ["approved", "awaiting_plan"]).order("created_at", { ascending: false });
  let { data, error } = await q("id, name, status, is_premium");
  if (error?.code === "42703") ({ data, error } = await q("id, name, status"));
  return ((error ? [] : data ?? []) as unknown as { id: string; name: string; status: string; is_premium?: boolean }[]).map((p) => ({ ...p, is_premium: Boolean(p.is_premium) }));
}
