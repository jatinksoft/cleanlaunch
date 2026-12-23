import { timingSafeEqual } from "node:crypto";
import { hasServerEnv, serverEnv } from "@/lib/server-env";
import { runDueCampaigns } from "@/lib/campaigns";

// Up to ~100 emails at ~2 a second, with headroom.
export const maxDuration = 300;

/**
 * Daily campaign run (Vercel Cron, see vercel.json; 04:30 UTC = 10:00 IST). Each unfinished campaign
 * sends today's share (its own per-day limit and the global CAMPAIGN_DAILY_CAP). Safe to re-run:
 * recipients are claimed before sending and Resend de-duplicates by idempotency key.
 */
export async function GET(request: Request) {
  if (!hasServerEnv("CRON_SECRET", "SUPABASE_SECRET_KEY")) return new Response("not configured", { status: 500 });
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${serverEnv("CRON_SECRET")}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return new Response("unauthorized", { status: 401 });

  const started = Date.now();
  const result = await runDueCampaigns(started + maxDuration * 1000).catch((e: Error) => ({ error: e.message, ran: 0 }));
  if ("error" in result && result.error) console.error("[cron.campaigns]", result.error);
  return Response.json(result);
}
