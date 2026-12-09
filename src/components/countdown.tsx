"use client";

import { useEffect, useState } from "react";
import { formatCountdown } from "@/lib/format";

/** Live countdown to a target time. Renders a stable server value first to avoid hydration mismatch. */
export function Countdown({ to, initial, compact = false }: { to: string; initial: string; compact?: boolean }) {
  const [text, setText] = useState(initial);

  useEffect(() => {
    const target = new Date(to).getTime();
    const tick = () => setText(formatCountdown(target - Date.now(), compact));
    const id = setInterval(tick, 1000);
    tick();
    return () => clearInterval(id);
  }, [to, compact]);

  return (
    <time dateTime={to} suppressHydrationWarning style={{ fontVariantNumeric: "tabular-nums" }}>
      {text}
    </time>
  );
}
