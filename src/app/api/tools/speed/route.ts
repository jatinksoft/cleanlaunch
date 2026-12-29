import type { NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { allowRequest, clientIp } from "@/lib/rate-limit";
import { hasServerEnv, serverEnv } from "@/lib/server-env";
import { toWebUrl } from "@/lib/tools/checks";
import { readPageSpeed, readScores, type PageSpeedAnswer } from "@/lib/tools/pagespeed";

// Google opens the page on a slow phone, which often takes 20 s or more.
export const maxDuration = 60;

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });

/** GET /api/tools/speed?q=https://example.com/ → Google's PageSpeed Insights for one page, on a phone and on a computer. The key stays here. Part of the full report, so it needs a login too. */
export async function GET(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "Not allowed.");
  const url = toWebUrl(request.nextUrl.searchParams.get("q") ?? "");
  if (!url || url.username || url.password) return fail(400, "Enter a website address, like example.com.");
  if (!hasServerEnv("PAGESPEED_API_KEY")) return fail(503, "Google's test isn't set up here yet.");
  if (!(await getUser())) return fail(401, "Log in to run Google's test.");
  if (!allowRequest(`speed:${clientIp(request.headers)}`, 4, 60_000)) return fail(429, "That's a lot of tests. Please wait a minute and try again.");

  const ask = (strategy: "mobile" | "desktop") => {
    const query = new URLSearchParams([["url", url.toString()], ["strategy", strategy], ...["performance", "accessibility", "best-practices", "seo"].map((c) => ["category", c]), ["locale", "en"]]);
    // The key goes in a header: addresses end up in logs.
    return fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${query}`, { headers: { "X-Goog-Api-Key": serverEnv("PAGESPEED_API_KEY") }, cache: "no-store", signal: AbortSignal.timeout(55_000) });
  };
  try {
    // Both at once. The mobile test is the report; without the desktop one it is still complete.
    const [res, desktop] = await Promise.all([ask("mobile"), ask("desktop").then(async (r) => (r.ok ? readScores((await r.json()) as PageSpeedAnswer) : null)).catch(() => null)]);
    if (res.status === 429) return fail(503, "Google's daily limit for this test is used up. Please try again tomorrow.");
    if (!res.ok) {
      const { error } = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      // A page Google can't open comes back as an error with Lighthouse's reason. Anything else is about our key.
      if (/lighthouse|document/i.test(error?.message ?? "")) return fail(422, "Google couldn't open this page.");
      console.error("[tools] speed", res.status, error?.message?.slice(0, 200));
      return fail(502, "Google's test didn't work just now. Please try again.");
    }
    const report = readPageSpeed((await res.json()) as PageSpeedAnswer, desktop, url.toString());
    return report ? Response.json({ ok: true, report }, { headers: { "Cache-Control": "private, no-store" } }) : fail(422, "Google couldn't measure this page.");
  } catch (err) {
    if ((err as Error).name === "TimeoutError") return fail(504, "Google's test took too long. Please try again.");
    console.error("[tools] speed", err);
    return fail(502, "Google's test didn't work just now. Please try again.");
  }
}
