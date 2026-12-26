"use client";

import { useEffect } from "react";
import { SOURCE_COOKIE, SOURCE_DAYS, parseSource, sourceFromVisit } from "@/lib/signup-source";

/**
 * Remembers the first link that brought someone here, so a sign-up days later still counts for it.
 * First-party cookie, no request. The first tagged link wins; it also replaces a plain referral.
 */
export function SourceTracker() {
  useEffect(() => {
    const visit = sourceFromVisit(new URL(window.location.href), document.referrer);
    if (!visit) return;
    const saved = document.cookie.split("; ").find((c) => c.startsWith(`${SOURCE_COOKIE}=`))?.slice(SOURCE_COOKIE.length + 1);
    if (saved) {
      let known = {} as ReturnType<typeof parseSource>;
      try {
        known = parseSource(decodeURIComponent(saved));
      } catch {
        // broken value: replace it
      }
      if (known.source || (known.referrer && !visit.source)) return;
    }
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${SOURCE_COOKIE}=${encodeURIComponent(JSON.stringify(visit))}; path=/; max-age=${SOURCE_DAYS * 86_400}; samesite=lax${secure}`;
  }, []);
  return null;
}
