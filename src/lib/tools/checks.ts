/** Shapes shared by the check API (server) and the tool UIs (client). No runtime dependencies. */

export type CheckStatus = "pass" | "warn" | "fail";
export type CheckItem = { id: string; group: string; label: string; status: CheckStatus; detail: string; fix?: string };

export type SiteReport = { url: string; score: number; items: CheckItem[] };
export type PreviewReport = {
  url: string;
  host: string;
  title: string;
  description: string;
  /** Absolute og:image URL, and the image itself when it is a PNG, JPEG or WebP under 1 MB. */
  imageUrl?: string;
  imageData?: string;
  largeCard: boolean;
  items: CheckItem[];
};
export type RedirectReport = { hops: { url: string; status: number; ms: number }[]; stoppedBy?: string; items: CheckItem[] };
export type EmailReport = { domain: string; items: CheckItem[]; records: { name: string; type: string; value: string }[] };

export type QA = { q: string; a: string };
export type KitReport = {
  /** The address to use in files: the page's own canonical when it is on the same website. */
  url: string;
  /** The address we loaded. Use it to run a check again. */
  checked: string;
  host: string;
  score: number;
  items: CheckItem[];
  /** What the page itself says, in its own words. Missing = the page doesn't say it clearly. */
  name: string;
  what?: string;
  audience?: string;
  price?: string;
  features: string[];
  /** Starting points the maker edits: the page's own text where it is good enough. */
  title: string;
  description: string;
  tagline?: string;
  /** Questions found on the page, then common ones. An empty answer means the page has none. */
  faq: QA[];
  pages: { title: string; url: string; note: string }[];
  image?: string;
  logo?: string;
  email?: string;
  socials: Partial<Record<"x" | "linkedin" | "github" | "instagram" | "youtube" | "facebook", string>>;
  /** Start of the readable text, for the prompt the maker can give to their own AI assistant. */
  text: string;
  /** False when the page says it is not in English: the wording checks only know English. */
  english: boolean;
};

/** `llmsFull` is made only when the site has none. */
export type AiFilesReport = { url: string; score: number; items: CheckItem[]; llmsFull?: string; pages: number };

export type SitemapReport = {
  url: string;
  /** `opened` = we loaded it and it may be listed. Otherwise it is only a link we saw. */
  pages: { url: string; opened: boolean }[];
  skipped: { url: string; reason: string }[];
  /** `missing` = pages we found that it lacks. Undefined when it is an index or too long to compare. */
  existing?: { /** It may exist: we couldn't load it. */ unread?: boolean; count: number; missing?: string[] };
};

/** The SEO growth kit: four checks in one. While it is paid and not bought, the server leaves out `text` and sets `price`. */
export type PackReport = {
  url: string;
  /** The address we loaded: what to open again after a purchase. */
  checked: string;
  host: string;
  score: number;
  /** No value = that check failed; the others still count. */
  parts: { name: string; slug: string; value?: number }[];
  points: CheckItem[];
  pointCount: number;
  files: { name: string; where: string; text?: string }[];
  price?: number;
};

export type Reports = { pack: PackReport; aifiles: AiFilesReport; sitemap: SitemapReport; kit: KitReport; site: SiteReport; preview: PreviewReport; redirects: RedirectReport; email: EmailReport };
export type CheckName = keyof Reports;
export type CheckResponse<K extends CheckName> = { ok: true; report: Reports[K] } | { ok: false; error: string };

const WEIGHT: Record<string, number> = { https: 3, indexable: 3, title: 3, description: 2, h1: 2, viewport: 2, ogImage: 2, bots: 3, listed: 3, text: 3, definition: 2, meta: 2 };
const CREDIT: Record<CheckStatus, number> = { pass: 1, warn: 0.5, fail: 0 };

/** Weighted share of checks passed, 0 to 100. */
export function scoreOf(items: CheckItem[]): number {
  const weight = (i: CheckItem) => WEIGHT[i.id] ?? 1;
  const total = items.reduce((sum, i) => sum + weight(i), 0);
  return Math.round((items.reduce((sum, i) => sum + weight(i) * CREDIT[i.status], 0) / total) * 100);
}

/**
 * Visitors type "example.com", "https://example.com/x" or paste with spaces. Returns an absolute
 * http(s) URL, or null when it cannot be a public website.
 */
export function toWebUrl(input: string, defaultScheme: "https" | "http" = "https"): URL | null {
  const raw = input.trim();
  if (!raw || raw.length > 500) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `${defaultScheme}://${raw}`;
  if (!URL.canParse(withScheme)) return null;
  const url = new URL(withScheme);
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!/\.[a-z0-9-]{2,}\.?$/i.test(url.hostname)) return null;
  url.hash = "";
  return url;
}

/** "Jane <jane@mail.example.com>", an address, a URL or a bare domain → the domain. */
export function toDomain(input: string): string | null {
  const raw = input.trim().replace(/>$/, "");
  const url = toWebUrl(raw.includes("@") ? raw.slice(raw.lastIndexOf("@") + 1) : raw);
  const host = url?.hostname.replace(/^www\./, "").replace(/\.$/, "");
  return host && /[a-z]/i.test(host.slice(host.lastIndexOf(".") + 1)) ? host : null;
}
