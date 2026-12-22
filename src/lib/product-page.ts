import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicDb } from "@/lib/supabase/public";
import { TAGS, productTag } from "@/lib/cache-tags";
import { currentWeek, isoWeekOf } from "@/lib/weeks";
import {
  type Db,
  getApprovedByMaker,
  getComments,
  getProductExtras,
  getSimilarProducts,
  getWeeklyAwards,
  selectProduct,
  selectProfile,
} from "@/lib/products";
import { createClient } from "@/lib/supabase/server";

const SLUG = /^[a-z0-9-]{1,80}$/;

/** Everything the product page renders, fetched in one parallel round after the product itself. */
async function load(db: Db, slug: string, approvedOnly: boolean) {
  if (!SLUG.test(slug)) return null;
  const product = await selectProduct(db, slug, approvedOnly);
  if (!product) return null;
  const live = product.status === "approved";
  const [comments, { reviews, media }, similar, maker, makerProducts, awards] = await Promise.all([
    getComments(product.id, db),
    getProductExtras(product.id, db),
    live ? getSimilarProducts(product.id, product.category?.slug) : Promise.resolve([]),
    selectProfile("id", product.maker_id, db),
    getApprovedByMaker(product.maker_id, db).catch(() => []),
    getWeeklyAwards([product.id], db),
  ]);
  return {
    product,
    comments,
    reviews,
    media,
    similar,
    maker,
    makerProducts,
    award: awards[0] ?? null,
    liveThisWeek: live && !!product.launch_date && isoWeekOf(new Date(`${product.launch_date}T00:00:00Z`)) === currentWeek(),
  };
}

export type ProductPageData = NonNullable<Awaited<ReturnType<typeof load>>>;

/**
 * A live product page's data, identical for every visitor, so it is cached and the page is served
 * from the CDN. Edits, comments, reviews, screenshots and moderation call revalidateProduct(slug);
 * votes and payments expire the board tag. Unknown slugs cache as null until an approval clears them.
 */
export async function getLiveProductPage(slug: string): Promise<ProductPageData | null> {
  "use cache";
  cacheTag(productTag(slug), TAGS.board);
  cacheLife("board");
  const data = await load(publicDb, slug, true);
  // S5: the live page ships to everyone, so it carries only what it shows. The reviewer's note to the
  // maker is for the maker (rendered on non-live pages only). IDs stay: they are random UUIDs that the
  // client uses to show owner tools, and RLS guards every action behind them.
  return data ? { ...data, product: { ...data.product, review_note: null } } : null;
}

/** Not live yet (pending, changes requested, awaiting a plan…): read through RLS, so only the maker and admins see it. */
export async function getPrivateProductPage(slug: string): Promise<ProductPageData | null> {
  return load((await createClient()) as unknown as Db, slug, false);
}

/** Most upvoted live products, prerendered at build; every other slug renders on first visit, then is cached. */
export async function getTopProductSlugs(limit = 50): Promise<string[]> {
  "use cache";
  cacheTag(TAGS.board);
  cacheLife("catalog");
  const { data } = await publicDb.from("products").select("slug").eq("status", "approved").order("upvote_count", { ascending: false }).limit(limit);
  return (data ?? []).map((r) => r.slug as string);
}
