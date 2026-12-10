"use client";

import { useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/icon";
import { formatCountdown } from "@/lib/format";
import type { HeaderPulse } from "@/lib/pulse";
import styles from "./search-pulse.module.css";

const ROTATE_SECONDS = 4;

// One shared 1s clock. Server snapshot is 0, so the first paint (and hydration) shows the
// plain placeholder; live messages start on the client with no hydration mismatch.
function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}
const nowSeconds = () => Math.floor(Date.now() / 1000);
const serverSeconds = () => 0;

type Message = { icon: IconName; text: string; tone?: "hot" | "warm" | "new" };

/**
 * Rotating live facts inside the header search pill: this week's leader, the board
 * countdown, open launch spots and the newest launch. Real data only; the first message
 * is always the search placeholder so the pill still reads as search.
 */
export function SearchPulse({ pulse, placeholder }: { pulse: HeaderPulse | null; placeholder: string }) {
  const now = useSyncExternalStore(subscribe, nowSeconds, serverSeconds);

  if (!pulse || now === 0) return <span className={styles.text}>{placeholder}</span>;

  const ends = Date.parse(pulse.endsAt) / 1000;
  const starts = Date.parse(pulse.startsAt) / 1000;
  const left = ends - now;
  const messages: Message[] = [{ icon: "search", text: placeholder }];
  if (pulse.top) messages.push({ icon: "flame", text: `${pulse.top.name} leads ${pulse.week}`, tone: "hot" });
  if (left > 0) messages.push({ icon: "clock", text: `Board closes in ${formatCountdown(left * 1000, true)}`, tone: "warm" });
  if (pulse.spotsLeft > 0) messages.push({ icon: "rocket", text: `${pulse.spotsLeft} launch ${pulse.spotsLeft === 1 ? "spot" : "spots"} left this week` });
  if (pulse.latest) messages.push({ icon: "sparkles", text: `Just launched: ${pulse.latest.name}`, tone: "new" });

  const index = Math.floor(now / ROTATE_SECONDS) % messages.length;
  const m = messages[index];
  const progress = Math.min(1, Math.max(0, (now - starts) / (ends - starts)));

  return (
    <>
      <span className={styles.text} aria-hidden="true">
        <span key={index} className={styles.msg} data-tone={m.tone}>
          {index > 0 && <Icon name={m.icon} size={14} />}
          {m.text}
        </span>
      </span>
      <span className="sr-only">{placeholder}</span>
      <i className={styles.week} style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
    </>
  );
}
