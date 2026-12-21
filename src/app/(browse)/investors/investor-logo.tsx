"use client";

import { useState } from "react";
import styles from "./investors.module.css";

/**
 * The fund's real logo (proxied from our domain); falls back to a coloured initials tile.
 * The ref check catches images that already failed before hydration (onError fired with no listener yet).
 */
export function InvestorLogo({ slug, name, size = 44 }: { slug: string; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initials = name.replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className={styles.logo} style={{ width: size, height: size }} data-failed={failed || undefined} aria-hidden="true">
      {failed ? initials : (
        // eslint-disable-next-line @next/next/no-img-element -- small same-origin icon, CDN-cached
        <img ref={(el) => { if (el?.complete && el.naturalWidth === 0) setFailed(true); }} src={`/api/investor-icon/${slug}`} alt="" width={size - 12} height={size - 12} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      )}
    </span>
  );
}
