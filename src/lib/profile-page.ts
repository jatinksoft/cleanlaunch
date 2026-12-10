import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicDb } from "@/lib/supabase/public";
import { TAGS, userTag } from "@/lib/cache-tags";
import { getApprovedByMaker, getCommentsByUser, getWeeklyAwards, selectProfile } from "@/lib/products";
import { getUpvotedProducts } from "@/lib/dashboard";

const USERNAME = /^[a-z0-9_]{3,30}$/;

/**
 * A public profile (header, launches, awards, recent comments), the same for every visitor, so the
 * page prerenders and ships from the CDN. Profile edits clear everything (revalidatePath layout),
 * comments clear user:<id>, votes and approvals clear the board tag.
 */
export async function getProfilePage(username: string) {
  "use cache";
  cacheTag(TAGS.board);
  cacheLife("catalog");
  if (!USERNAME.test(username)) return null;
  const profile = await selectProfile("username", username, publicDb);
  if (!profile) return null;
  cacheTag(userTag(profile.id));
  const [products, comments] = await Promise.all([
    getApprovedByMaker(profile.id, publicDb),
    getCommentsByUser(profile.id, 5, publicDb),
  ]);
  const awards = await getWeeklyAwards(products.map((p) => p.id), publicDb);
  return { profile, products, comments, awards };
}

export type ProfilePageData = NonNullable<Awaited<ReturnType<typeof getProfilePage>>>;

/** What a member upvoted (upvotes are public). */
export async function getProfileUpvoted(profileId: string) {
  "use cache";
  cacheTag(TAGS.board);
  cacheLife("board");
  return (await getUpvotedProducts(profileId, publicDb).catch(() => [])).slice(0, 30);
}
