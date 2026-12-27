"use client";

import { useNow } from "@/lib/use-now";
import { formatCountdown } from "@/lib/format";

/**
 * Live countdown to a target time. Shares the page's 1s clock; before hydration it shows `initial`
 * (computed where the request time is allowed) or a neutral dash, so cached HTML stays valid. A minute may pass between the HTML and `initial`: the clock corrects it.
 */
export function Countdown({ to, initial, compact = false }: { to: string; initial?: string; compact?: boolean }) {
  const now = useNow(1000);
  const text = now ? formatCountdown(new Date(to).getTime() - now, compact) : (initial ?? "—");
  return (
    <time dateTime={to} suppressHydrationWarning style={{ fontVariantNumeric: "tabular-nums" }}>
      {text}
    </time>
  );
}
