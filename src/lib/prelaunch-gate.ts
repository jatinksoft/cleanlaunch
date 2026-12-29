import { env } from "@/lib/env";

/**
 * Pre-launch gate, used by the proxy on every page request, so it must stay cheap:
 * - The flag is one tiny REST read kept in memory per server instance and refreshed in the background
 *   every 20s (admin toggles reach visitors within ~20s). Never read = "off": the site never locks itself.
 * - Signed-in admins see the real site. Their role is read once (see updateSession), then an HMAC-signed
 *   cookie answers. Web Crypto, so it runs in any runtime.
 */
export const PREVIEW_COOKIE = "cl_preview";
/** Cookie value for an admin who wants to see what visitors see. It ends by itself after an hour. */
export const PREVIEW_OFF = "off";
const PREVIEW_DAYS = 30;
export const previewCookie = (seconds = PREVIEW_DAYS * 86_400) =>
  ({ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: seconds }) as const;

/** Paths that stay reachable while the site is in pre-launch mode. */
const OPEN = [
  // /go/ and /badge/: outbound links and badges embedded on makers' sites must keep working.
  "/launch", "/admin", "/api/", "/go/", "/badge/", "/auth/", "/login", "/forgot-password", "/reset-password", "/check-email",
  "/unsubscribe", "/.well-known/", "/manifest.webmanifest", "/privacy", "/terms", "/refund-policy", "/shipping-policy", "/about", "/faq", "/contact", "/opengraph-image", "/icon", "/apple-icon", "/robots.txt", "/sitemap.xml", "/llms.txt",
];
export const isOpenDuringPrelaunch = (pathname: string) => OPEN.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`)));

let cached: { on: boolean; until: number } | null = null;
let inflight: { read: Promise<boolean>; at: number } | null = null;

async function readFlag(): Promise<boolean> {
  let on = cached?.on ?? false;
  try {
    const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/site_settings?select=prelaunch&id=eq.true`, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (res.ok) on = Boolean(((await res.json()) as { prelaunch?: boolean }[])[0]?.prelaunch);
    else if (res.status === 400 || res.status === 404) on = false; // migration 0028 not run
  } catch {
    // network hiccup: keep the last known value (or "off" if never read)
  }
  cached = { on, until: Date.now() + 20_000 };
  inflight = null;
  return on;
}

/** One read at a time. One older than the 3 s limit was frozen together with its server and may never end: start again. */
function refresh(): Promise<boolean> {
  if (!inflight || Date.now() - inflight.at > 4000) inflight = { read: readFlag(), at: Date.now() };
  return inflight.read;
}

/**
 * Stale-while-revalidate: only the very first request on an instance waits for the read; after that
 * every request answers from memory instantly and an expired value is refreshed in the background.
 * `exact` waits for the refresh instead. Use it for rarely requested files that caches keep (sitemap, llms.txt):
 * the server may sleep before a background refresh ends, and they would tell Google "not launched" for days.
 */
export async function isPrelaunch(exact = false): Promise<boolean> {
  if (!cached) return refresh();
  if (cached.until > Date.now()) return cached.on;
  const next = refresh();
  return exact ? next : cached.on;
}

async function sign(value: string) {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`${secret}:cleanlaunch-preview-v1`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
  return Array.from(mac.slice(0, 20), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Cookie value for an admin's preview: "<expiry ms>.<mac>". */
export async function previewToken(days = PREVIEW_DAYS) {
  const exp = String(Date.now() + days * 86_400_000);
  const mac = await sign(exp);
  return mac ? `${exp}.${mac}` : null;
}

export async function hasValidPreview(token: string | undefined) {
  if (!token) return false;
  const [exp, mac] = token.split(".");
  if (!exp || !mac || !/^\d{13}$/.test(exp) || Number(exp) < Date.now()) return false;
  const expected = await sign(exp);
  if (!expected || expected.length !== mac.length) return false;
  let diff = 0;
  for (let i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
