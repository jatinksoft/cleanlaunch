import "server-only";

/**
 * Fixed-window limiter held in memory: no network call, so it adds nothing to a request.
 * It is per server instance, a first line against one visitor hammering an endpoint, not a global
 * quota. Use a Vercel Firewall rate-limit rule on the path if a hard limit is ever needed.
 */
const windows = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 5000;

export function allowRequest(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = windows.get(key);
  if (entry && entry.resetAt > now) {
    entry.count += 1;
    return entry.count <= limit;
  }
  if (windows.size >= MAX_KEYS) {
    for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k);
    if (windows.size >= MAX_KEYS) windows.clear();
  }
  windows.set(key, { count: 1, resetAt: now + windowMs });
  return true;
}

/**
 * The caller's IP for rate limits. On Vercel both headers are set by the platform (a client can't spoof
 * them); x-real-ip first, then the first x-forwarded-for hop.
 */
export function clientIp(h: Headers): string {
  return h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
