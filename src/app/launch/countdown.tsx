"use client";

import { useNow } from "@/lib/use-now";
import styles from "./launch.module.css";

/** T-minus clock to launch. Renders dashes on the server (CDN-safe), live digits after hydration. */
export function Countdown({ launchAt }: { launchAt: string | null }) {
  const now = useNow(1000);
  const target = launchAt ? Date.parse(launchAt) : NaN;
  const left = Number.isFinite(target) && now > 0 ? Math.max(0, target - now) : null;
  const parts: [string, number | null][] = [
    ["days", left == null ? null : Math.floor(left / 86_400_000)],
    ["hrs", left == null ? null : Math.floor(left / 3_600_000) % 24],
    ["min", left == null ? null : Math.floor(left / 60_000) % 60],
    ["sec", left == null ? null : Math.floor(left / 1000) % 60],
  ];

  if (!launchAt) {
    return <p className={styles.tbd}><span className={styles.pulse} aria-hidden="true" />Launch date coming soon</p>;
  }
  return (
    <div className={styles.countdown} role="timer" aria-label="Time until launch">
      <span className={styles.tminus}>T-minus</span>
      <ol>
        {parts.map(([label, value]) => (
          <li key={label}>
            <strong>{value == null ? "--" : String(value).padStart(2, "0")}</strong>
            <small>{label}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}
