import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { TAGS } from "@/lib/cache-tags";
import { getWeekBoard } from "@/lib/promo";
import { currentWeek, weekEndsAt, weekLabel, weekStart } from "@/lib/weeks";

/** Spots on the weekly board shown as "open" (same rule as the home page). */
const BOARD_SPOTS = 5;

export type HeaderPulse = {
  week: string; // "Week 50"
  startsAt: string; // ISO, Monday 00:00 UTC
  endsAt: string; // ISO, next Monday 00:00 UTC
  top: { name: string; slug: string } | null; // most upvoted this week
  latest: { name: string; slug: string } | null; // newest launch this week
  spotsLeft: number;
};

/**
 * Live facts for the header search pill. Reads the shared, tag-cached weekly board,
 * so it adds no extra database round trip to any page.
 */
export async function getHeaderPulse(): Promise<HeaderPulse> {
  "use cache";
  cacheTag(TAGS.board);
  cacheLife("board");
  const week = currentWeek();
  const board = await getWeekBoard(week, 50).catch(() => []);
  const top = board.reduce<(typeof board)[number] | null>((a, p) => (!a || p.upvote_count > a.upvote_count ? p : a), null);
  const latest = board.reduce<(typeof board)[number] | null>((a, p) => (!a || (p.launch_date ?? "") > (a.launch_date ?? "") ? p : a), null);
  return {
    week: weekLabel(week),
    startsAt: weekStart(week).toISOString(),
    endsAt: weekEndsAt(week),
    top: top && top.upvote_count > 0 ? { name: top.name, slug: top.slug } : null,
    latest: latest && latest.id !== top?.id ? { name: latest.name, slug: latest.slug } : null,
    spotsLeft: Math.max(0, BOARD_SPOTS - board.length),
  };
}
