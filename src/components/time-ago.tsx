"use client";

import { useNow } from "@/lib/use-now";
import { timeAgoFrom } from "@/lib/format";

const absolute = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * "3 hours ago", computed in the browser. The prerendered (CDN) HTML carries the absolute date,
 * so cached pages never show a stale relative time and hydration never mismatches.
 */
export function TimeAgo({ iso, className }: { iso: string; className?: string }) {
  const now = useNow(60_000);
  return (
    <time dateTime={iso} className={className} title={absolute.format(new Date(iso))}>
      {now ? timeAgoFrom(iso, now) : absolute.format(new Date(iso))}
    </time>
  );
}
