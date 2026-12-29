import { decodeEntities, type Attrs, type PageText } from "@/lib/html-scan";
import type { CheckItem, CheckList, CheckStatus } from "./checks";
import { lower, mainBlocks, sameSite } from "./kit";
import type { Crawl } from "./seo-audit";
import { analyseText } from "./text";

/** The parts of the full report that need the whole page: extra checks, and the complete list behind a check. Pure. */

const MAX_ROWS = 60;
const clip = (s: string, n = 200) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const list = (label: string, rows: string[]): CheckList => ({ label, total: rows.length, rows: rows.slice(0, MAX_ROWS).map((r) => clip(r)) });
const filled = (lists: CheckList[]) => lists.filter((l) => l.total);
const item = (id: string, label: string, status: CheckStatus, detail: string, fix: string, lists: CheckList[] = []): CheckItem => ({ group: "", id, label, status, detail: clip(detail, 600), fix: status === "pass" ? undefined : fix, lists: filled(lists) });
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

export type DetailInput = {
  url: URL;
  html: string;
  /** False when the page was longer than we read: then nothing may be counted. */
  whole: boolean;
  /** Tags in the whole page, and the scripts inside <head>. */
  elements: number;
  headScripts: Attrs[];
  headers: Record<string, string | string[] | undefined>;
  title: string;
  english: boolean;
  home: PageText;
  images: Attrs[];
  /** Copies in <noscript>, for images that a script loads. */
  spare: Attrs[];
  scripts: Attrs[];
  styles: Attrs[];
  metas: Attrs[];
  crawl?: Crawl;
  /** Pictures the server really sends in an old format. Undefined = we couldn't tell. */
  oldImages?: string[];
};

/** The real address: pages that load images late put a tiny placeholder in src. */
const srcOf = (t: Attrs) => decodeEntities([t.src, t["data-src"], t["data-lazy-src"], t["data-original"]].find((s) => s && !s.startsWith("data:")) ?? t.src ?? "").trim();
const unique = (list: string[]) => [...new Set(list.filter(Boolean))];
/** Words that say nothing about the topic: numbers, currencies, parts of addresses, buttons and the cookie notice. */
const NOISE = /^(\d.*|usd|eur|gbp|inr|cad|aud|sgd|aed|rs|www|com|org|net|http|https|cookies?|menu|cart|checkout|login|log|sign|account|search|skip|content|close|open|toggle|click|here|read|learn|view|see|add|notify|call|email|submit|home|page|next|previous|back|sale|price|sold|quick)$/;

export const pictureUrls = (images: Attrs[]) => unique(images.map(srcOf)).filter((s) => !s.startsWith("data:"));
/** Every picture the page loads. When a script fills some in, their real addresses are in <noscript>. */
export const loadedPictures = (images: Attrs[], spare: Attrs[]) => pictureUrls(images.some((i) => !srcOf(i) || srcOf(i).startsWith("data:")) ? [...images, ...spare] : images);
/** Pictures with an old file name. Many hosts send WebP under these names, so ask the server before calling them old. */
export const oldPictures = (html: string, images: Attrs[]) => (/<source\b[^>]{0,400}image\/(webp|avif)/i.test(html) ? [] : pictureUrls(images).filter((s) => /\.(jpe?g|png|bmp)([?#]|$)/i.test(s)));

export function detailItems(d: DetailInput): { index: CheckItem[]; content: CheckItem[]; speed: CheckItem[] } {
  const header = (name: string) => String(d.headers[name] ?? "");
  const files = unique(d.scripts.map(srcOf));
  const sheets = unique(d.styles.map((s) => decodeEntities(s.href ?? "")));
  const pictures = loadedPictures(d.images, d.spare);
  const all = files.length + sheets.length + pictures.length;

  const waiting = d.headScripts.filter((s) => s.src && s.async === undefined && s.defer === undefined && !/module/i.test(s.type ?? "") && s.nomodule === undefined).map(srcOf);
  const old = d.oldImages;

  const path = d.url.pathname;
  const urlFaults = [/[A-Z]/.test(path) && "capital letters", path.includes("_") && "underscores", (path + d.url.search).length > 100 && "over 100 characters", d.url.search && "a “?” with settings"].filter((x) => typeof x === "string" && x);

  const versions = ["server", "x-powered-by"].map(header).filter((v) => /\/\s?\d|\d\.\d/.test(v)).map((v) => clip(v, 60));
  const frame = header("x-frame-options") || /frame-ancestors/i.test(header("content-security-policy"));
  const unguarded = [!header("x-content-type-options") && "X-Content-Type-Options", !frame && "X-Frame-Options"].filter((x) => typeof x === "string");
  const refresh = d.metas.find((m) => /^refresh$/i.test(m["http-equiv"] ?? ""));
  const charset = /charset=([\w-]+)/i.exec(header("content-type"))?.[1] ?? d.metas.find((m) => m.charset)?.charset ?? /charset=([\w-]+)/i.exec(d.metas.find((m) => /content-type/i.test(m["http-equiv"] ?? ""))?.content ?? "")?.[1];

  const blocks = mainBlocks(d.home);
  const words = analyseText(blocks.map((b) => b.text).join("\n"));
  const reading = analyseText(blocks.filter((b) => b.tag === "p" && /[.!?]$/.test(b.text)).map((b) => b.text).join("\n"));
  const top = words.topWords.filter((t) => !NOISE.test(t.word));
  const inTitle = top.slice(0, 5).filter((t) => lower(d.title).includes(lower(t.word)));

  return {
    index: [
      ...(path === "/" && !d.url.search ? [] : [item("urlFriendly", "Page address", urlFaults.length ? "warn" : "pass", urlFaults.length ? `${path + d.url.search} has ${urlFaults.join(" and ")}.` : `${path} is short and readable.`, "Use short addresses with small letters and hyphens. If you change one, redirect the old address.")]),
      ...(refresh ? [item("metaRefresh", "Automatic reload", "warn", `The page reloads or moves on by itself (${clip(refresh.content ?? "", 80)}).`, "Remove the meta refresh tag. To move a page, use a 301 redirect.")] : []),
    ],
    content: [
      // Word counts and reading ease only know English.
      ...(d.english && words.words >= 100 && top.length >= 3 ? [item("keywords", "Words you use most", inTitle.length || !d.title ? "pass" : "warn", inTitle.length ? `Your title uses ${inTitle.map((t) => `“${t.word}”`).join(", ")}.` : `The title has none of your five most used words: ${top.slice(0, 5).map((t) => t.word).join(", ")}.`, "If these words are what buyers search for, put the main one in your title. If not, the text may be about the wrong thing.", [list("Most used words", top.map((t) => `${t.word}: ${t.count} times`))])] : []),
      ...(d.english && reading.ease !== null && reading.words >= 100 ? [item("reading", "Easy to read", reading.ease >= 30 ? "pass" : "warn", `Reading ease ${reading.ease} of 100: ${reading.ease >= 60 ? "easy for most people" : reading.ease >= 30 ? "fairly hard, fine for experts" : "very hard"}.`, "Use shorter sentences and everyday words.")] : []),
    ],
    speed: [
      item("requests", "Files the page loads", all <= 100 ? "pass" : "warn", `${count(all, "file")} named in the HTML: ${count(files.length, "script")}, ${count(sheets.length, "style file")} and ${count(pictures.length, "image")}.`, "Remove what you don't need, and load images further down only when people scroll (loading=\"lazy\").", [list("Scripts", files), list("Style files", sheets), list("Images", pictures)]),
      item("blocking", "Scripts that hold up the page", waiting.length ? "warn" : "pass", waiting.length ? `${count(waiting.length, "script")} in the <head> must load before anything shows.` : "No script in the <head> holds up the page.", "Add defer or async to them, or move them to the end of the page. Test the page afterwards.", [list("Scripts without defer or async", waiting)]),
      ...(pictures.length && old ? [item("imageFormat", "Modern image files", old.length ? "warn" : "pass", old.length ? `${count(old.length, "image is", "images are")} sent as JPG or PNG. WebP and AVIF are usually much smaller.` : "We found no image in an old format. This doesn't check how big they are.", "Save them as WebP or AVIF, or let your image host convert them.", [list("Older formats", old)])] : []),
      ...(d.whole ? [item("domSize", "Size of the page's code", d.elements <= 1500 ? "pass" : "warn", `About ${count(d.elements, "HTML element")}.`, "Over 1,500 elements makes phones slow. Split the page or simplify repeated blocks.")] : []),
      item("doctype", "HTML5 page", /^(?:\uFEFF|\s|<!--[^>]{0,500}-->){0,20}<!doctype html/i.test(d.html.slice(0, 5000)) ? "pass" : "warn", /^(?:\uFEFF|\s|<!--[^>]{0,500}-->){0,20}<!doctype html/i.test(d.html.slice(0, 5000)) ? "The page starts with <!DOCTYPE html>." : "The page doesn't start with <!DOCTYPE html>, so browsers use old layout rules.", "Make <!DOCTYPE html> the first line."),
      item("charset", "Character set", charset ? "pass" : "warn", charset ? `Set to ${clip(charset, 30)}.` : "Not set, so letters like é or ₹ may look broken.", "Add <meta charset=\"utf-8\"> at the top of the <head>."),
      item("serverHeader", "Server version hidden", versions.length ? "warn" : "pass", versions.length ? `Your server tells everyone its version: ${versions.join(", ")}.` : "Your server doesn't show version numbers.", "Turn this off in your server settings. Attackers look for old versions."),
      item("protection", "Safety headers", unguarded.length ? "warn" : "pass", unguarded.length ? `Missing: ${unguarded.join(", ")}.` : "The two basic ones are set.", "Set X-Content-Type-Options to nosniff and X-Frame-Options to SAMEORIGIN in your hosting settings. They protect visitors; they don't change your place in Google."),
    ],
  };
}

/** Everything behind a check that the short text only counts. By check id. */
export function detailLists({ url, home, images, crawl }: DetailInput): Record<string, CheckList[]> {
  const blocks = mainBlocks(home);
  const inside = new Map<string, string>(), outside = new Map<string, string>();
  for (const l of home.links) {
    if (!URL.canParse(l.href, url)) continue;
    const u = new URL(l.href, url);
    if (!/^https?:$/.test(u.protocol)) continue;
    const own = u.host.replace(/^www\./, "") === url.host.replace(/^www\./, "");
    const key = own ? u.pathname + u.search : u.host + (u.pathname === "/" ? "" : u.pathname);
    const map = sameSite(u.host, url.host) ? inside : outside;
    if (!map.has(key)) map.set(key, l.text.trim());
  }
  const links = (map: Map<string, string>) => [...map].map(([to, text]) => `${clip(text, 80) || "(icon or picture)"} → ${to}`);
  const listed = crawl?.pages.filter((p) => p.listed) ?? [];
  const path = (u: string) => new URL(u).pathname;
  const of = (kind: Crawl["problems"][number]["kind"]) => (crawl?.problems ?? []).filter((p) => p.kind === kind).map((p) => `${path(p.url)}: ${p.note}${p.from ? `, linked from ${path(p.from)}` : ""}`);
  const lists: Record<string, CheckList[]> = {
    headings: ["h1", "h2", "h3", "h4", "h5", "h6"].map((h) => list(h.toUpperCase(), blocks.filter((b) => b.tag === h).map((b) => b.text))),
    insideLinks: [list("Links to your own pages", links(inside)), list("Links to other websites", links(outside))],
    alt: [list("No alt text at all", images.filter((i) => i.alt === undefined).map((i) => srcOf(i) || "an inline image"))],
    pagesBroken: [list("Broken", of("broken"))],
    pagesMoved: [list("Redirects", (crawl?.problems ?? []).filter((p) => p.kind === "redirect" && p.from).map((p) => `${path(p.url)}: ${p.note}, linked from ${path(p.from!)}`))],
    pagesTitles: [list("Every page we opened", listed.map((p) => `${path(p.url)}: ${p.title || "(no title)"}`))],
    pagesDescriptions: [list("No description", listed.filter((p) => !p.description).map((p) => path(p.url)))],
    pagesH1: [list("No H1", listed.filter((p) => !p.h1).map((p) => path(p.url)))],
    pagesText: [list("Under 50 words", listed.filter((p) => p.words < 50).map((p) => `${path(p.url)}: ${p.words} words`))],
    pagesHidden: [list("Not to be listed", of("noindex"))],
  };
  return Object.fromEntries(Object.entries(lists).map(([id, l]) => [id, filled(l)]));
}
