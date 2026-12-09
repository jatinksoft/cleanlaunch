"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const SKIP = /^\/(admin|dashboard|settings|submit|welcome)/;

/**
 * Counts impressions: an element with `data-imp="<productId>"` (add `data-imp-ad` for ads)
 * that is at least half visible for 1 second. Batched and sent with sendBeacon; the server
 * de-duplicates per visitor. No cookies, no third-party scripts.
 */
export function ImpressionTracker() {
  const path = usePathname();

  useEffect(() => {
    if (SKIP.test(path) || !("IntersectionObserver" in window)) return;
    const seen = new Set<string>();
    const queue = { organic: new Set<string>(), ad: new Set<string>() };
    const timers = new Map<Element, number>();

    const flush = () => {
      for (const [key, ids] of Object.entries(queue) as ["organic" | "ad", Set<string>][]) {
        if (ids.size === 0) continue;
        const blob = new Blob([JSON.stringify({ ids: [...ids].slice(0, 50), ad: key === "ad" })], { type: "application/json" });
        if (!navigator.sendBeacon?.("/api/track", blob)) fetch("/api/track", { method: "POST", body: blob, keepalive: true }).catch(() => {});
        ids.clear();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (e.isIntersecting) {
            timers.set(el, window.setTimeout(() => {
              const id = el.dataset.imp!;
              const ad = el.hasAttribute("data-imp-ad");
              const key = `${ad ? "a" : "o"}:${id}`;
              if (!seen.has(key)) { seen.add(key); queue[ad ? "ad" : "organic"].add(id); }
              io.unobserve(el);
            }, 1000));
          } else {
            clearTimeout(timers.get(el));
          }
        }
      },
      { threshold: 0.5 },
    );

    const scan = (root: ParentNode) => root.querySelectorAll<HTMLElement>("[data-imp]").forEach((el) => io.observe(el));
    scan(document);
    const mo = new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => n instanceof HTMLElement && (n.matches("[data-imp]") ? io.observe(n) : scan(n)))));
    mo.observe(document.body, { childList: true, subtree: true });

    const interval = window.setInterval(flush, 5000);
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flush();
      io.disconnect(); mo.disconnect(); clearInterval(interval);
      timers.forEach((t) => clearTimeout(t));
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [path]);

  return null;
}
