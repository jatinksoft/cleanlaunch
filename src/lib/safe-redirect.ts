/**
 * Prevents open-redirect attacks: only allow same-site relative paths.
 * Browsers drop tabs and line breaks, so "/<tab>/evil.com" would become "//evil.com".
 * Rejects "//evil.com", "/\\evil.com", absolute URLs, etc.
 */
export function safeRedirect(target: unknown, fallback = "/dashboard"): string {
  if (typeof target !== "string" || !target.startsWith("/") || target.startsWith("//") || /[\\\u0000-\u001f]/.test(target)) {
    return fallback;
  }
  return target;
}
