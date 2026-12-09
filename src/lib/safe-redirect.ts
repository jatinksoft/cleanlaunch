/**
 * Prevents open-redirect attacks: only allow same-site relative paths.
 * Rejects "//evil.com", "/\\evil.com", absolute URLs, etc.
 */
export function safeRedirect(target: unknown, fallback = "/dashboard"): string {
  if (typeof target !== "string" || !target.startsWith("/") || target.startsWith("//") || target.includes("\\")) {
    return fallback;
  }
  return target;
}
