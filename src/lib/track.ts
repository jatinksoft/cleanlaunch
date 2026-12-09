import "server-only";
import { headers } from "next/headers";
import { publicDb as supabase } from "@/lib/supabase/public";

// Cookie-less client: request APIs aren't available inside after(); the RPCs are granted to anon
// and validate/de-duplicate everything in the database.

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse/i;

/**
 * Step 1 (during the request): read headers and derive an anonymous visitor id:
 * SHA-256(ip + user-agent + UTC day). Rotates daily, never stores the raw IP.
 * Returns null for bots so they're never counted.
 */
export async function getVisitor(): Promise<string | null> {
  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return null;
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "0.0.0.0";
  const day = new Date().toISOString().slice(0, 10);
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}|${ua}|${day}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/**
 * Step 2 (can run inside `after()`): record the event. Uses a cookie-less client because
 * request APIs aren't available after the response; the RPC is granted to anon and
 * validates/de-duplicates everything in the database.
 */
export async function recordProductEvent(productId: string, kind: "view" | "click" | "ad_click", visitor: string | null) {
  if (!visitor) return;
  try {
    const { error } = await supabase.rpc("track_product_event", { p_product_id: productId, p_kind: kind, p_visitor: visitor });
    if (error) console.error("[track]", error.code, error.message);
  } catch (e) {
    console.error("[track]", e); // analytics must never break a page
  }
}

/** Batched list impressions (from /api/track). */
export async function recordImpressions(ids: string[], kind: "impression" | "ad_impression", visitor: string | null) {
  if (!visitor || ids.length === 0) return;
  try {
    const { error } = await supabase.rpc("track_impressions", { p_ids: ids, p_kind: kind, p_visitor: visitor });
    if (error && error.code !== "PGRST202") console.error("[track.imp]", error.code, error.message); // PGRST202: migration 0010 not run yet
  } catch (e) {
    console.error("[track.imp]", e);
  }
}
