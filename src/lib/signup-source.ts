/** Where a visitor first came from. Shared by the browser (writes the cookie) and the server (reads it). */

export const SOURCE_COOKIE = "cl_src";
export const SOURCE_DAYS = 30;

export const SOURCE_FIELDS = ["source", "medium", "campaign", "term", "content", "referrer", "landing"] as const;
export type SignupSource = Partial<Record<(typeof SOURCE_FIELDS)[number], string>>;

/** Printable, one line, short. "LinkedIn" and "linkedin" count as one source. */
const clean = (v: unknown, lower: boolean) => {
  if (typeof v !== "string") return undefined;
  const s = v.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 100);
  return (lower ? s.toLowerCase() : s) || undefined;
};

/** The tags on a link plus the site it was on. Null for a plain direct visit. */
export function sourceFromVisit(url: URL, referrer: string): SignupSource | null {
  const tag = (name: string) => clean(url.searchParams.get(`utm_${name}`), true);
  const from = URL.canParse(referrer) ? new URL(referrer).hostname.replace(/^www\./, "") : "";
  // Our own pages and the Google sign-in screen are not where someone came from.
  const outside = from && from !== url.hostname.replace(/^www\./, "") && from !== "accounts.google.com" ? clean(from, true) : undefined;
  const found: SignupSource = { source: tag("source"), medium: tag("medium"), campaign: tag("campaign"), term: tag("term"), content: tag("content"), referrer: outside };
  return Object.values(found).some(Boolean) ? { ...found, landing: clean(url.pathname, false) } : null;
}

/** The cookie can be edited by its owner, so it is untrusted: known fields only, cleaned again. */
export function parseSource(raw: string | undefined): SignupSource {
  if (!raw || raw.length > 3000) return {};
  try {
    const d = JSON.parse(raw) as Record<string, unknown> | null;
    if (typeof d !== "object" || d === null) return {};
    return Object.fromEntries(SOURCE_FIELDS.map((k) => [k, clean(d[k], k !== "landing")]).filter(([, v]) => v));
  } catch {
    return {};
  }
}

/** Just the utm_ tags of a link, so a redirect on our side doesn't lose them. */
export function utmOnly(url: URL): string {
  const tags = [...url.searchParams].filter(([k]) => /^utm_(source|medium|campaign|term|content)$/.test(k));
  return tags.length ? `?${new URLSearchParams(tags)}` : "";
}
