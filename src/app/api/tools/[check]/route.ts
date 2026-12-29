import type { NextRequest } from "next/server";
import { allowRequest, clientIp } from "@/lib/rate-limit";
import { ClosedError, gate, gateBattle, requireTurn } from "@/lib/seo-kit";
import { lockKit, lockPack, lockSeo, lockSite } from "@/lib/tools/locks";
import type { PaidTool } from "@/lib/tools/paid";
import { checkBattle, CHECKS, CheckError } from "@/lib/tools/run-checks";

// The slowest check follows links for up to about 20 s; the others need half of that.
export const maxDuration = 30;

const fail = (status: number, error: string, field?: string) => Response.json({ ok: false, error, field }, { status, headers: { "Cache-Control": "no-store" } });

type Check = keyof typeof CHECKS | "battle";

/** Whose lock each check answers to. The AI report holds fixes from both kits, so neither lock may be open to the other's. */
const LOCK = { battle: ["ai-website-battle"], pack: ["seo-growth-kit"], seo: ["seo-growth-kit"], ai: ["seo-growth-kit", "ai-seo-kit"], kit: ["ai-seo-kit"], site: ["website-checker"] } satisfies Record<string, PaidTool[]>;

/** Run a check and pass it through its tool's lock. `shared` = the same answer for everyone, so a shared cache may keep it. */
async function run(check: Check, input: string, rival: string): Promise<{ report: unknown; shared: boolean }> {
  if (Object.hasOwn(LOCK, check)) await requireTurn(LOCK[check as keyof typeof LOCK], input);
  switch (check) {
    case "battle":
      return { report: await gateBattle(await checkBattle(input, rival)), shared: false };
    case "pack": {
      const report = await CHECKS.pack(input);
      return { report: await gate(LOCK.pack, report.host, report, lockPack), shared: false };
    }
    case "seo": {
      const report = await CHECKS.seo(input);
      return { report: await gate(LOCK.seo, report.host, report, lockSeo), shared: false };
    }
    case "ai": {
      const report = await CHECKS.ai(input);
      return { report: await gate(LOCK.ai, report.host, report, lockSeo), shared: false };
    }
    case "kit": {
      const report = await CHECKS.kit(input);
      return { report: await gate(LOCK.kit, report.host, report, lockKit), shared: false };
    }
    case "site": {
      const report = await CHECKS.site(input);
      return { report: await gate(LOCK.site, new URL(report.url).hostname.replace(/^www\./, ""), report, lockSite), shared: false };
    }
    default:
      return { report: await CHECKS[check](input), shared: true };
  }
}

/**
 * GET /api/tools/<battle|seo|ai|pack|aifiles|sitemap|kit|site|preview|redirects|email>?q=example.com (battle: &rival=other.com) → report.
 * The CDN keeps an answer that is the same for everyone for a minute, so a popular or repeated check never
 * reaches the function; short enough that a fix shows up on the next try.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/tools/[check]">) {
  const { check } = await params;
  if (check !== "battle" && !Object.hasOwn(CHECKS, check)) return fail(404, "Unknown check.");
  // Only our own pages may use this endpoint from a browser.
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "Not allowed.");

  const input = request.nextUrl.searchParams.get("q") ?? "";
  if (!input.trim() || input.length > 500) return fail(400, "Enter a website address, like example.com.");

  const rival = request.nextUrl.searchParams.get("rival") ?? "";
  if (check === "battle" && (!rival.trim() || rival.length > 500)) return fail(400, "Enter a website address, like example.com.", "rival");

  const ip = clientIp(request.headers);
  // The growth kit, the SEO report and the AI report run four checks at once and the battle two, so they have their own, lower limits.
  const own = { pack: 5, seo: 5, ai: 5, battle: 10 }[check];
  if (!(own ? allowRequest(`${check}:${ip}`, own, 60_000) : allowRequest(`tools:${ip}`, 20, 60_000))) return fail(429, "That's a lot of checks. Please wait a minute and try again.");

  try {
    const { report, shared } = await run(check as Check, input, rival);
    // A locked tool answers differently per visitor, so no shared cache may keep it.
    return Response.json({ ok: true, report }, { headers: { "Cache-Control": shared ? "public, max-age=0, s-maxage=60" : "private, no-store" } });
  } catch (err) {
    if (err instanceof ClosedError) return Response.json({ ok: false, error: err.message, closed: err.closed }, { status: err.closed.used ? 403 : 401, headers: { "Cache-Control": "private, no-store" } });
    if (err instanceof CheckError) return fail(422, err.message, err.field);
    console.error("[tools]", check, err);
    return fail(500, "Something went wrong on our side. Please try again.");
  }
}
