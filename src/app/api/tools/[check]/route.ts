import type { NextRequest } from "next/server";
import { allowRequest } from "@/lib/rate-limit";
import { gateKit } from "@/lib/seo-kit";
import { CHECKS, CheckError } from "@/lib/tools/run-checks";

// The slowest check follows links for up to about 20 s; the others need half of that.
export const maxDuration = 30;

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * GET /api/tools/<pack|aifiles|sitemap|kit|site|preview|redirects|email>?q=example.com → report for the free tools.
 * Public data. The CDN keeps each answer for a minute, so a popular or repeated check never
 * reaches the function; short enough that a fix shows up on the next try.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/tools/[check]">) {
  const { check } = await params;
  if (!Object.hasOwn(CHECKS, check)) return fail(404, "Unknown check.");
  // Only our own pages may use this endpoint from a browser.
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "Not allowed.");

  const input = request.nextUrl.searchParams.get("q") ?? "";
  if (!input.trim() || input.length > 500) return fail(400, "Enter a website address, like example.com.");

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  // The kit runs four checks at once, so it has its own, lower limit.
  if (!(check === "pack" ? allowRequest(`kit:${ip}`, 5, 60_000) : allowRequest(`tools:${ip}`, 20, 60_000))) return fail(429, "That's a lot of checks. Please wait a minute and try again.");

  try {
    if (check === "pack") {
      const { report, shared } = await gateKit(await CHECKS.pack(input));
      // Once the kit is paid the answer depends on who asks, so no shared cache may keep it.
      return Response.json({ ok: true, report }, { headers: { "Cache-Control": shared ? "public, max-age=0, s-maxage=60" : "private, no-store" } });
    }
    const report = await CHECKS[check as keyof typeof CHECKS](input);
    return Response.json({ ok: true, report }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } });
  } catch (err) {
    if (err instanceof CheckError) return fail(422, err.message);
    console.error("[tools]", check, err);
    return fail(500, "Something went wrong on our side. Please try again.");
  }
}
