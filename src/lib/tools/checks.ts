/** Shapes shared by the check API (server) and the tool UIs (client). No runtime dependencies. */

import type { Offer } from "./offer";

export type CheckStatus = "pass" | "warn" | "fail";
/** Everything a check looked at. `total` counts the rows we left out too. */
export type CheckList = { label: string; total: number; rows: string[] };
export type CheckItem = { id: string; group: string; label: string; status: CheckStatus; detail: string; fix?: string; lists?: CheckList[] };

/** Set by the server when this visitor sees only the free part. `hidden` = how many results were left out. */
export type Locked = { price: number; /** Free: opens with an account. Without it, the tool is paid. */ login?: true; /** This is the member's one preview of the month. */ monthly?: true; hidden: number; counts?: Record<CheckStatus, number> };
/** Not even the free part of a paid tool: log in first, or this month's preview went to another website (`host`, next one on `next`). `site` is what a payment would open. */
export type Closed = { price: number; site: string; used?: { host: string; next: string } };

export type SiteReport = { url: string; score: number; items: CheckItem[]; locked?: Locked };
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
  /** What it sells in a buyer's words, when the page makes that clear. */
  offer?: Offer;
  price?: string;
  features: string[];
  /** The page itself calls them features or services. Otherwise they are only its headings. */
  featuresNamed?: boolean;
  /** Tags and schema types the page has already: files that go next to them must not repeat them. */
  present?: { tags: string[]; types: string[]; /** A company block is there, even one with a typing mistake. */ company?: boolean };
  /** Starting points the maker edits: the page's own text where it is good enough. */
  title: string;
  description: string;
  /** The ones on the page now. */
  pageTitle?: string;
  metaDescription?: string;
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
  locked?: Locked;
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

/** The SEO growth kit: four checks in one. While it is locked, files have no `text`. */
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
  locked?: Locked;
};

/** Schema of one more page. `made` = a block to add, only when the page says nothing about itself. */
export type PageSchema = { url: string; types: string[]; current: string; made?: string; note?: string };

export type SeoCard = {
  id: string;
  kind: "site" | "file" | "page";
  name: string;
  hint: string;
  /** Where the improved version goes. */
  where: string;
  /** What we changed in the improved version, said next to it. */
  note?: string;
  /** Good to have, but its absence is no mistake. */
  optional?: boolean;
  status: "good" | "improve" | "missing" | "unread";
  score?: number;
  /** Checks passed and done. Also sent while the card is locked. */
  passed: number;
  total: number;
  items: CheckItem[];
  current?: string;
  made?: string;
  /** Lines of `made` (from 0) that the current file lacks. Only for files we add to. */
  added?: number[];
  /** For the questions card: what buyers ask, with the answers the page already gives. */
  questions?: QA[];
  /** For the schema card: the other pages we opened. */
  pages?: PageSchema[];
  /** An improved version exists, even when `made` is held back. */
  ready: boolean;
};
export type Level = "high" | "medium" | "low" | "pass";
/** The free part of a locked report: how much is wrong where, and what to look at first. Never a fix. */
export type SeoPreview = { counts: Record<Level, number>; areas: { id: string; name: string; score: number }[]; first: { id: string; name: string; detail: string; level: Level }[] };
/** `at` = when we checked. `files` = scripts, styles and images named in the HTML. */
export type SeoFacts = { at: string; ms: number; kb: number; secure: boolean; files: number; title: string; description: string; /** Missing when it can't be counted: an index of sitemaps, or a very long file. */ sitemapPages?: number };
/** Only in the AI report. All of it is open to everyone. `value` is missing when the page doesn't say it. */
export type AiFacts = {
  assistants: { name: string; status: "open" | "part" | "blocked" | "unknown"; detail: string }[];
  known: { label: string; value?: string }[];
  /** What buyers would ask an assistant. Empty when the page doesn't make clear what it sells. */
  questions: string[];
  /** Why the score can't be high, whatever else is good. */
  closed?: string;
};
export type SeoReport = { url: string; checked: string; host: string; score: number; cards: SeoCard[]; /** For the top of the report. */ facts?: SeoFacts; /** Present = this is the AI report: same checks, sorted and scored for AI. */ ai?: AiFacts; /** Instead of the checks, while it is locked. */ preview?: SeoPreview; locked?: Locked };

type BattleSide = Pick<KitReport, "url" | "checked" | "host" | "score" | "english">;
export type BattleRow = { id: string; group: string; label: string; you: CheckItem; rival: CheckItem };
export type BattleReport = {
  you: BattleSide;
  rival: BattleSide;
  result: "win" | "lose" | "draw";
  total: number;
  aheadCount: number;
  behindCount: number;
  /** Points where the other site does better. */
  behind: BattleRow[];
  rows: BattleRow[];
  /** Your score once every one of those is fixed. */
  scoreAfter?: number;
  locked?: Locked;
};

export type Tally = { score: number; named: number; asked: number };
/** `count` = answers that name it. `questions` = their numbers, from 0. */
export type Rival = { name: string; host?: string; you: boolean; count: number; first: number; questions: number[] };
export type VisibilityReport = {
  total: Tally;
  /** `places` has one entry per question: null = not read, rank 0 = not named. `names` = the first others. */
  engines: (Tally & { engine: string; at: number; before?: Tally & { at: number }; places: ({ rank: number; names: string[] } | null)[] })[];
  board: Rival[];
  sites: { host: string; url: string; count: number }[];
  /** Other addresses AI gave next to the product's name. */
  wrong: string[];
  rivalCount: number;
  siteCount: number;
  locked?: Locked;
};

type SpeedMetric = { label: string; value: string; status: CheckStatus };
type SpeedFix = { title: string; detail: string };
/** Google's four scores, 0 to 100, with its own names. */
export type GoogleScores = { performance: number; accessibility?: number; practices?: number; seo?: number };
/** Google's PageSpeed Insights for one page. The details are of the mobile test. `real` = what Chrome users saw, when Google has enough of them. */
export type SpeedReport = { url: string; mobile: GoogleScores; /** Missing when only the mobile test worked. */ desktop?: GoogleScores; real?: { wholeSite: boolean; metrics: SpeedMetric[] }; lab: SpeedMetric[]; fixes: SpeedFix[]; seoFixes: SpeedFix[] };

export type Reports = { speed: SpeedReport; battle: BattleReport; seo: SeoReport; ai: SeoReport; pack: PackReport; aifiles: AiFilesReport; sitemap: SitemapReport; kit: KitReport; site: SiteReport; preview: PreviewReport; redirects: RedirectReport; email: EmailReport };
export type CheckName = keyof Reports;
export type CheckResponse<K extends CheckName> = { ok: true; report: Reports[K] } | { ok: false; error: string; /** Which address the problem is about, when two were sent. */ field?: "you" | "rival"; closed?: Closed };

const WEIGHT: Record<string, number> = { https: 3, indexable: 3, title: 3, description: 2, h1: 2, viewport: 2, ogImage: 2, bots: 3, listed: 3, text: 3, definition: 2, meta: 2, pagesBroken: 3, robotsGoogle: 3, pagesTitles: 2, httpRedirect: 2, schemaNeeded: 2, schemaValid: 2, sitemapWrong: 2, sitemapHost: 2, insecure: 2, canonicalOnce: 2, ogImageAlt: 0.5, imageSizes: 0.5, zoom: 0.5, linkText: 0.5, scripts: 0.5, keywords: 0.5, reading: 0.5, urlFriendly: 0.5, requests: 0.5, imageFormat: 0.5, domSize: 0.5, serverHeader: 0.5, aboutPage: 0.5, profiles: 0.5, protection: 0.5, charset: 0.5 };
/** How much a check counts: 1 unless it is named above. */
export const weightOf = (i: CheckItem) => WEIGHT[i.id] ?? 1;
const CREDIT: Record<CheckStatus, number> = { pass: 1, warn: 0.5, fail: 0 };

/** Weighted share of checks passed, 0 to 100. */
export function scoreOf(items: CheckItem[]): number {
  const total = items.reduce((sum, i) => sum + weightOf(i), 0);
  return Math.round((items.reduce((sum, i) => sum + weightOf(i) * CREDIT[i.status], 0) / total) * 100);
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
