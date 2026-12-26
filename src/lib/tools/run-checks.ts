import "server-only";
import { Resolver } from "node:dns/promises";
import { metaMap, readBlocks, scanHtml, type PageText, type ScannedHtml } from "@/lib/html-scan";
import { safeFetch, type Hop, type SafeResponse } from "@/lib/safe-fetch";
import { fetchImageDataUrl, siteInfoFromHtml } from "@/lib/site-info";
import { scoreOf, toDomain, toWebUrl, type AiFilesReport, type CheckItem, type CheckName, type CheckStatus, type EmailReport, type KitReport, type PackReport, type PreviewReport, type RedirectReport, type Reports, type SiteReport, type SitemapReport } from "./checks";
import { aiFileItems, buildLlmsFull, llmsLinks, RETRY, sitemapLine, UNREAD } from "./ai-files";
import { analyseKit, bareHost, faqFromJsonLd, findFaq, keyPages, mentionsPrice } from "./kit";
import { isNoindex } from "./robots";
import { openPoints, packFiles, packScore } from "./pack";
import { MAX_SITEMAP_PAGES, pageKey, sitemapLinks, sitemapUrls } from "./sitemap";

/** A problem we can explain to the visitor. Anything else is logged and shown as a generic message. */
export class CheckError extends Error {}

const item = (group: string, id: string, label: string, status: CheckStatus, detail: string, fix?: string): CheckItem => ({ group, id, label, status, detail, fix: status === "pass" ? undefined : fix });

/* ---------- shared: load a page ---------- */

/** Why a request failed, in words a founder can act on. */
function explain(err: unknown): string {
  const { message = "", code = "", name = "" } = err as { message?: string; code?: string; name?: string };
  if (message === "private" || message === "bad_url" || message === "https_only") return "That address can't be checked. Use a public website link.";
  if (message === "too_many_redirects") return "That link redirects too many times.";
  if (message === "bad_redirect") return "That link redirects to an address that isn't valid.";
  if (name === "TimeoutError" || name === "AbortError" || code === "ABORT_ERR" || code === "ETIMEDOUT") return "That website took too long to answer.";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN" || code === "ENODATA") return "We couldn't find that domain. Check the spelling.";
  if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "EPIPE") return "That website refused the connection.";
  if (/CERT|TLS|SSL|SIGNATURE/.test(code)) return "That website's HTTPS certificate isn't valid, so browsers would show a warning.";
  return "We couldn't read that website right now. Please try again.";
}

const running = new Map<string, Promise<unknown>>();
/** Checks that start together ask for the same page and files: let them share one request. */
function shared<T>(key: string, run: () => Promise<T>): Promise<T> {
  const now = running.get(key);
  if (now) return now as Promise<T>;
  const next = run().finally(() => running.delete(key));
  running.set(key, next);
  return next;
}

const loadPage = (input: string) => shared(`page ${input.trim()}`, () => fetchPage(input));

async function fetchPage(input: string) {
  const url = toWebUrl(input);
  if (!url) throw new CheckError("Enter a website address, like example.com.");
  let res: SafeResponse;
  try {
    res = await safeFetch(url, { accept: "text/html,application/xhtml+xml", allowHttp: true, timeoutMs: 8000, maxRedirects: 5 });
  } catch (err) {
    throw new CheckError(explain(err));
  }
  if (res.status === 401 || res.status === 403 || res.status === 429) throw new CheckError(`That website blocked our checker (HTTP ${res.status}). Its bot protection may also block link previews.`);
  if (res.status >= 400) throw new CheckError(`That page answered with an error (HTTP ${res.status}).`);
  if (!(res.headers["content-type"] ?? "").includes("html")) throw new CheckError("That link isn't a web page.");
  const page = scanHtml(res.body.toString("utf8"), ["html", "meta", "link", "h1", "img"]);
  return { res, page, meta: metaMap(page) };
}

/**
 * A text file at the site root. Null = it isn't there (404, or an HTML page, which many apps send for every
 * path). Undefined = we couldn't tell, for example because the site was slow or refused us: never call that
 * "missing", or someone replaces a good file.
 */
const rootFile = (path: string, base: URL) => shared(`file ${new URL(path, base)}`, () => fetchRootFile(path, base));

async function fetchRootFile(path: string, base: URL): Promise<string | null | undefined> {
  try {
    const file = await safeFetch(new URL(path, base), { allowHttp: true, maxBytes: 64 * 1024, timeoutMs: 5000 });
    const text = file.body.toString("utf8");
    if (file.status === 200) return /^\s*<(!doctype html|html)/i.test(text) ? null : text;
    return file.status === 404 || file.status === 410 ? null : undefined;
  } catch {
    return undefined;
  }
}

/** Everything that asks search engines to hold back: robots tags and the X-Robots-Tag header. */
const robotsDirectives = (meta: Map<string, string>, res: SafeResponse) => `${meta.get("robots") ?? ""},${meta.get("googlebot") ?? ""},${res.headers["x-robots-tag"] ?? ""}`.toLowerCase();

const relLinks = (page: ScannedHtml, rel: string) => page.tags("link").filter((l) => (l.rel ?? "").toLowerCase().split(/\s+/).includes(rel));
const resolveUrl = (href: string | undefined, base: URL) => (href && URL.canParse(href, base) ? new URL(href, base) : undefined);

function titleItem(group: string, title: string): CheckItem {
  const n = title.length;
  if (!n) return item(group, "title", "Page title", "fail", "No <title> tag found.", "Add a title with your product name and what it does, about 30 to 60 characters.");
  const ok = n >= 15 && n <= 65;
  return item(group, "title", "Page title", ok ? "pass" : "warn", `${n} characters: “${title.slice(0, 120)}”`, n < 15 ? "Say what the product does, not only its name." : "Search results cut long titles. Aim for 60 characters or fewer.");
}

function descriptionItem(group: string, description: string): CheckItem {
  const n = description.length;
  if (!n) return item(group, "description", "Meta description", "fail", "No meta description found.", "Add one or two sentences (70 to 160 characters) that make someone want to click.");
  const ok = n >= 70 && n <= 165;
  return item(group, "description", "Meta description", ok ? "pass" : "warn", `${n} characters.`, n < 70 ? "Use the space: 70 to 160 characters works best." : "Search results usually cut this after about 160 characters.");
}

/* ---------- website checker ---------- */

async function checkSite(input: string): Promise<SiteReport> {
  const { res, page, meta } = await loadPage(input);
  const url = res.url;

  const [robots, sitemap, llms] = await Promise.all([rootFile("/robots.txt", url), rootFile("/sitemap.xml", url), rootFile("/llms.txt", url)]);

  const SEARCH = "Search";
  const SHARE = "Sharing";
  const TRUST = "Trust and speed";
  const AI = "AI assistants";
  const items: CheckItem[] = [];

  const directives = robotsDirectives(meta, res);
  const hidden = isNoindex(directives);
  items.push(item(SEARCH, "indexable", "Visible to search engines", hidden ? "fail" : "pass", hidden ? "The page asks search engines not to list it (noindex)." : "Nothing blocks the page from being listed.", "Remove the noindex robots tag or X-Robots-Tag header before you launch."));
  items.push(titleItem(SEARCH, page.title), descriptionItem(SEARCH, meta.get("description") ?? ""));

  const h1 = page.tags("h1").length;
  items.push(item(SEARCH, "h1", "Main heading", h1 === 1 ? "pass" : h1 ? "warn" : "fail", h1 === 1 ? "One H1 heading." : h1 ? `${h1} H1 headings.` : "No H1 heading in the page's HTML.", h1 ? "Keep one H1 for the main message and use H2 for sections." : "Add one H1 that says what you do. If JavaScript adds it later, render it on the server."));

  const canonical = resolveUrl(relLinks(page, "canonical")[0]?.href, url);
  const elsewhere = canonical && bareHost(canonical.hostname) !== bareHost(url.hostname);
  items.push(item(SEARCH, "canonical", "Canonical link", elsewhere ? "fail" : canonical ? "pass" : "warn", elsewhere ? `It names another website: ${canonical.toString().slice(0, 200)}` : canonical ? canonical.toString() : "No canonical link found.", elsewhere ? "Point it to this page's own address. As it is, search engines may list the other website instead." : "Add <link rel=\"canonical\"> so duplicate URLs count as one page."));

  const images = page.tags("img");
  // alt="" marks decoration; it does not describe anything, so it is counted apart (bug #23).
  const noAlt = images.filter((i) => i.alt === undefined).length;
  const emptyAlt = images.filter((i) => i.alt !== undefined && !String(i.alt).trim()).length;
  const described = images.length - noAlt - emptyAlt;
  const altStatus: CheckStatus = noAlt || (images.length > 0 && described === 0) ? "warn" : "pass";
  items.push(item(SEARCH, "alt", "Image descriptions", altStatus, images.length ? `${described} of ${images.length} images are described${emptyAlt ? `, ${emptyAlt} marked decorative (alt="")` : ""}${noAlt ? `, ${noAlt} have no alt` : ""}.` : "No images in the page's HTML.", "Describe each meaningful image in its alt text. Use alt=\"\" only for decoration."));

  items.push(item(SEARCH, "robots", "robots.txt", typeof robots === "string" ? "pass" : "warn", robots === undefined ? UNREAD : robots === null ? "Not found." : "Found.", robots === undefined ? RETRY : "Add a robots.txt file that links to your sitemap."));
  const hasSitemap = /^\s*sitemap\s*:/im.test(robots ?? "") || /<(urlset|sitemapindex)\b/i.test(sitemap ?? "");
  // Found is not enough: the addresses inside must be clean and must load (bug #22).
  const locs = [...(sitemap ?? "").matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
  const doubleSlash = locs.filter((l) => l.replace(/^https?:\/\//i, "").includes("//")).length;
  const sample = locs.slice(0, 3);
  const sampleBad = (await Promise.all(sample.map(async (l) => {
    try {
      const r = await safeFetch(l, { allowHttp: true, maxBytes: 1, timeoutMs: 5000, maxRedirects: 0 });
      return r.status !== 200;
    } catch {
      return true;
    }
  }))).filter(Boolean).length;
  const sitemapProblem = doubleSlash ? `${doubleSlash} of ${locs.length} addresses contain "//".` : sampleBad ? `${sampleBad} of the first ${sample.length} addresses don't load directly (error or redirect).` : "";
  items.push(item(SEARCH, "sitemap", "Sitemap", !hasSitemap || sitemapProblem ? "warn" : "pass", !hasSitemap ? (robots === undefined || sitemap === undefined ? UNREAD : "No sitemap in robots.txt or at /sitemap.xml.") : sitemapProblem || (locs.length ? `Found, ${locs.length} addresses; the first ones load.` : "Found."), sitemapProblem ? "List each page once with its exact final address: no double slashes, no redirects." : "Publish a sitemap.xml so new pages are found sooner."));

  const ogTitle = meta.get("og:title");
  const ogText = meta.get("og:description");
  items.push(item(SHARE, "ogText", "Share title and text", ogTitle && ogText ? "pass" : "warn", ogTitle && ogText ? "og:title and og:description are set." : `Missing ${[!ogTitle && "og:title", !ogText && "og:description"].filter(Boolean).join(" and ")}.`, "Add Open Graph tags so shared links show your own message."));
  const ogImage = meta.get("og:image") ?? meta.get("twitter:image");
  items.push(item(SHARE, "ogImage", "Share image", ogImage ? "pass" : "fail", ogImage ? "A share image is set." : "Links to this page show no image.", "Add an og:image, 1200 × 630 pixels."));
  const card = meta.get("twitter:card");
  items.push(item(SHARE, "card", "X card", card ? "pass" : "warn", card ? `twitter:card is “${card.slice(0, 40)}”.` : "No twitter:card tag.", "Add twitter:card with the value summary_large_image."));
  const icon = page.tags("link").some((l) => /(^|\s)(icon|apple-touch-icon)(\s|$)/i.test(l.rel ?? ""));
  items.push(item(SHARE, "icon", "Site icon", icon ? "pass" : "warn", icon ? "Linked in the page." : "No icon is linked in the page.", "Link an icon so tabs, bookmarks and search results show your logo."));

  const https = url.protocol === "https:";
  items.push(item(TRUST, "https", "HTTPS", https ? "pass" : "fail", https ? "The page loads over a secure connection." : "The page loads without encryption.", "Turn on HTTPS and redirect http:// to it."));
  const hsts = Boolean(res.headers["strict-transport-security"]);
  items.push(item(TRUST, "hsts", "Always secure", hsts ? "pass" : "warn", hsts ? "Strict-Transport-Security is set." : "No Strict-Transport-Security header.", "Send this header so browsers always use HTTPS for your site."));
  const viewport = Boolean(meta.get("viewport"));
  items.push(item(TRUST, "viewport", "Mobile layout", viewport ? "pass" : "fail", viewport ? "A viewport tag is set." : "No viewport tag, so phones show a shrunken desktop page.", "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">."));
  const lang = page.tags("html")[0]?.lang;
  items.push(item(TRUST, "lang", "Page language", lang ? "pass" : "warn", lang ? `Set to “${lang.slice(0, 20)}”.` : "The <html> tag has no lang attribute.", "Add lang=\"en\" (or your language) for screen readers and translation."));
  const ms = res.hops[res.hops.length - 1].ms;
  items.push(item(TRUST, "speed", "Server response", ms <= 1000 ? "pass" : ms <= 2500 ? "warn" : "fail", `${ms} ms to answer our server in Singapore.`, "Cache the page on a CDN so visitors everywhere get it quickly."));

  const types = structuredTypes(page.jsonLd);
  items.push(item(AI, "schema", "Structured data", types.length ? "pass" : "warn", types.length ? `Found ${types.slice(0, 4).join(", ")}.` : "No readable JSON-LD found.", "Add Organization or SoftwareApplication data so machines know what you offer."));
  items.push(item(AI, "llms", "llms.txt", typeof llms === "string" ? "pass" : "warn", llms === undefined ? UNREAD : llms === null ? "Not found. This is a new, optional convention." : "Found.", llms === undefined ? RETRY : "Publish a short llms.txt guide to your key pages."));

  return { url: url.toString(), score: scoreOf(items), items };
}

function structuredTypes(blocks: string[]): string[] {
  const types = new Set<string>();
  for (const block of blocks) {
    try {
      const data = JSON.parse(block);
      const nodes = [data].flat().flatMap((n) => [n, n?.["@graph"]].flat());
      for (const t of nodes.flatMap((n) => n?.["@type"] ?? [])) if (typeof t === "string") types.add(t.slice(0, 40));
    } catch {
      // Invalid JSON-LD is ignored by search engines too.
    }
  }
  return [...types];
}

/* ---------- AI SEO kit ---------- */

/** Another page of the same site, as text. Null when it can't be read: the report then says so by leaving the answer open. */
async function readExtra(url: string | undefined): Promise<PageText | null> {
  if (!url) return null;
  try {
    const res = await safeFetch(url, { accept: "text/html,application/xhtml+xml", allowHttp: true, timeoutMs: 5000 });
    return res.status === 200 && (res.headers["content-type"] ?? "").includes("html") ? readBlocks(res.body.toString("utf8")) : null;
  } catch {
    return null;
  }
}

/**
 * One request for the page, then robots.txt and llms.txt together with, at most, the pricing and FAQ
 * pages. Those two are loaded only when the first page left the question open.
 */
async function checkKit(input: string): Promise<KitReport> {
  const { res, page, meta } = await loadPage(input);
  const url = res.url;
  const html = res.body.toString("utf8");
  const home = readBlocks(html);
  const pages = keyPages(home, url);
  const linked = (kind: string) => pages.find((p) => p.kind === kind)?.url;

  const plain = (s: string) => readBlocks(s).blocks.map((b) => b.text).join(" ");
  const marked = faqFromJsonLd(page.jsonLd, plain);
  const visible = findFaq(home);
  let faq = marked.length >= visible.pairs.length ? marked : visible.pairs;

  const [robots, llms, pricing, faqPage] = await Promise.all([
    rootFile("/robots.txt", url),
    rootFile("/llms.txt", url),
    readExtra(mentionsPrice(home) ? undefined : linked("pricing")),
    readExtra(faq.length ? undefined : linked("faq")),
  ]);
  if (faqPage) faq = findFaq(faqPage).pairs;

  const report = analyseKit({
    url,
    canonical: resolveUrl(relLinks(page, "canonical")[0]?.href, url),
    directives: robotsDirectives(meta, res),
    lang: page.tags("html")[0]?.lang,
    pageTitle: page.title,
    metaDescription: meta.get("description") ?? "",
    info: siteInfoFromHtml(html, url),
    image: resolveUrl(meta.get("og:image") ?? meta.get("twitter:image"), url)?.toString(),
    home,
    extra: [pricing, faqPage].filter((p) => p !== null),
    faq,
    unanswered: visible.unanswered,
    pages,
    robots: robots ?? null,
    llms: llms === undefined ? undefined : llms !== null,
    schemaTypes: structuredTypes(page.jsonLd),
  });
  return { ...report, score: scoreOf(report.items) };
}

/** The sitemap from /sitemap.xml or robots.txt. Null only when we are sure there is none. */
function findSitemap(robots: string | null | undefined, root: string | null | undefined, declared: string | undefined, listed: string | null | undefined) {
  if (typeof root === "string") return root;
  if (declared) return listed; // named in robots.txt: whatever we found out about that file
  return robots === undefined ? undefined : root;
}

/* ---------- AI files ---------- */

const LLMS_LINKS = 3;
const FULL_PAGES = 5;

/** The page, then the four files together, then (only what is still needed) a few links and pages. */
async function checkAiFiles(input: string): Promise<AiFilesReport> {
  const { res, page, meta } = await loadPage(input);
  const url = res.url;
  const [robots, rootSitemap, llms, llmsFull] = await Promise.all(["/robots.txt", "/sitemap.xml", "/llms.txt", "/llms-full.txt"].map((path) => rootFile(path, url)));

  const html = res.body.toString("utf8");
  const home = readBlocks(html);
  const links = llmsLinks(llms ?? "", url);
  const sample = links.slice(0, LLMS_LINKS);
  const declared = typeof rootSitemap === "string" ? undefined : sitemapLine(robots);
  // Only a clear "not found" counts: sites often answer 403 or 405 to a checker, or are slow, while the page is fine.
  const isMissing = (link: string) => safeFetch(link, { allowHttp: true, maxBytes: 1, timeoutMs: 4000 }).then((r) => r.status === 404 || r.status === 410, () => false);
  const [listedSitemap, missing, extra] = await Promise.all([
    declared && URL.canParse(declared, url) ? rootFile(declared, url) : undefined,
    Promise.all(sample.map(isMissing)),
    llmsFull === null ? Promise.all(keyPages(home, url).slice(0, FULL_PAGES).map(async (p) => ({ ...p, page: await readExtra(p.url) }))) : [],
  ]);

  const items = aiFileItems({
    path: url.pathname + url.search,
    robots,
    sitemap: findSitemap(robots, rootSitemap, declared, listedSitemap),
    llms,
    llmsFull: llmsFull === undefined ? undefined : llmsFull !== null,
    links,
    badLinks: missing.filter(Boolean).length,
    checkedLinks: sample.length,
    schemaTypes: structuredTypes(page.jsonLd),
  });
  const pages = llmsFull === null ? [{ title: "Home", url: url.toString(), page: home }, ...extra.flatMap((p) => (p.page ? [{ title: p.title, url: p.url, page: p.page }] : []))] : [];
  return {
    url: url.toString(),
    score: scoreOf(items),
    items,
    llmsFull: pages.length ? buildLlmsFull(siteInfoFromHtml(html, url).name ?? url.hostname, meta.get("description") ?? "", pages) : undefined,
    pages: pages.length,
  };
}

/* ---------- sitemap ---------- */

const CRAWL_PAGES = 24;
const CRAWL_AT_ONCE = 6;
const CRAWL_START_UNTIL = 11_000; // the route may run 20 s, and a page may take 4 s

/** Follows links from the given page, a few at a time, and keeps the pages a search engine may list. */
async function checkSitemap(input: string): Promise<SitemapReport> {
  const started = performance.now();
  const { res, page, meta } = await loadPage(input);
  const base = res.url;
  const [robots, rootSitemap] = await Promise.all([rootFile("/robots.txt", base), rootFile("/sitemap.xml", base)]);
  const declared = typeof rootSitemap === "string" ? undefined : sitemapLine(robots);

  const seen = new Set<string>();
  const pages = new Map<string, { url: string; opened: boolean }>();
  const skipped: SitemapReport["skipped"] = [];
  const queue: string[] = [];
  const enqueue = (html: string, from: URL) => {
    // Links are resolved against the page they are on, then moved to the site's own address.
    const hrefs = readBlocks(html).links.flatMap((l) => (URL.canParse(l.href, from) ? [new URL(l.href, from).toString()] : []));
    for (const url of sitemapLinks(hrefs, base, robots ?? null)) {
      if (seen.size >= MAX_SITEMAP_PAGES || seen.has(pageKey(url))) continue;
      seen.add(pageKey(url));
      queue.push(url);
    }
  };
  /** Why a loaded page doesn't belong in a sitemap, or null when it does. */
  const problem = (r: SafeResponse, scan: ScannedHtml, m: Map<string, string>) => {
    if (isNoindex(robotsDirectives(m, r))) return "It asks search engines not to list it (noindex).";
    const canonical = resolveUrl(relLinks(scan, "canonical")[0]?.href, r.url);
    return canonical && pageKey(canonical.toString()) !== pageKey(r.url.toString()) ? `It names another page as the main one: ${canonical.toString().slice(0, 200)}` : null;
  };

  async function visit(url: string) {
    let r: SafeResponse;
    try {
      r = await safeFetch(url, { accept: "text/html,application/xhtml+xml", allowHttp: true, timeoutMs: 4000 });
    } catch {
      skipped.push({ url, reason: "It didn't load." });
      return;
    }
    if (r.status !== 200) return void skipped.push({ url, reason: `It answers with HTTP ${r.status}.` });
    if (!(r.headers["content-type"] ?? "").includes("html")) return void skipped.push({ url, reason: "It isn't a web page." });
    if (pageKey(r.url.toString()) !== pageKey(url)) {
      skipped.push({ url, reason: `It redirects to ${r.url.toString().slice(0, 200)}` });
      return;
    }
    const html = r.body.toString("utf8");
    const scan = scanHtml(html, ["html", "meta", "link"]);
    const reason = problem(r, scan, metaMap(scan));
    if (reason) skipped.push({ url, reason });
    else pages.set(pageKey(url), { url: base.origin + r.url.pathname, opened: true });
    enqueue(html, r.url);
  }

  const first = base.origin + base.pathname;
  seen.add(pageKey(first));
  const reason = problem(res, page, meta);
  if (reason) skipped.push({ url: first, reason });
  else pages.set(pageKey(first), { url: first, opened: true });
  enqueue(res.body.toString("utf8"), base);

  const listedSitemap = declared && URL.canParse(declared, base) ? rootFile(declared, base) : undefined;
  for (let opened = 0; queue.length && opened < CRAWL_PAGES && performance.now() - started < CRAWL_START_UNTIL; ) {
    const batch = queue.splice(0, Math.min(CRAWL_AT_ONCE, CRAWL_PAGES - opened));
    opened += batch.length;
    await Promise.all(batch.map(visit));
  }
  for (const url of queue) pages.set(pageKey(url), { url, opened: false });

  const list = [...pages.values()].sort((a, b) => a.url.localeCompare(b.url));
  const xml = findSitemap(robots, rootSitemap, declared, await listedSitemap);
  const known = typeof xml === "string" ? sitemapUrls(xml) : null;
  const keys = new Set(known?.map(pageKey));
  return {
    url: base.toString(),
    pages: list,
    skipped,
    existing: xml === null ? undefined : { unread: xml === undefined || undefined, count: known?.length ?? 0, missing: known ? list.filter((p) => !keys.has(pageKey(p.url))).map((p) => p.url) : undefined },
  };
}

/* ---------- SEO growth kit ---------- */

/** All four checks together. Only the first must work: it says what the page is; the others may fail alone. */
async function checkPack(input: string): Promise<PackReport> {
  const optional = <T>(run: Promise<T>) => run.catch((err: unknown) => {
    if (!(err instanceof CheckError)) console.error("[tools] pack part", err);
    return undefined;
  });
  const [kit, site, aifiles, sitemap] = await Promise.all([checkKit(input), optional(checkSite(input)), optional(checkAiFiles(input)), optional(checkSitemap(input))]);
  const all = { kit, site, aifiles, sitemap };
  const points = openPoints(all);
  return {
    url: kit.url,
    checked: kit.checked,
    host: kit.host,
    score: packScore(all),
    parts: [
      { name: "Search and sharing", slug: "website-checker", value: site?.score },
      { name: "Clear to AI", slug: "ai-seo-kit", value: kit.score },
      { name: "AI files", slug: "ai-files-checker", value: aifiles?.score },
      { name: "Pages for the sitemap", slug: "sitemap-generator", value: sitemap?.pages.length },
    ],
    points,
    pointCount: points.length,
    files: packFiles(all),
  };
}

/* ---------- link preview ---------- */

async function checkPreview(input: string): Promise<PreviewReport> {
  const { res, page, meta } = await loadPage(input);
  const url = res.url;
  const ogTitle = meta.get("og:title");
  const ogDescription = meta.get("og:description");
  const rawImage = meta.get("og:image") ?? meta.get("twitter:image");
  const image = resolveUrl(rawImage, url);
  const imageData = image ? await fetchImageDataUrl(image.toString(), 2) : undefined;
  const card = meta.get("twitter:card");

  const TEXT = "Text";
  const IMAGE = "Image";
  const items: CheckItem[] = [
    item(TEXT, "ogTitle", "og:title", ogTitle ? "pass" : "warn", ogTitle ? `${ogTitle.length} characters.` : "Missing. Apps fall back to the page title.", "Add og:title with a short, clear headline."),
    item(TEXT, "ogDescription", "og:description", ogDescription ? "pass" : "warn", ogDescription ? `${ogDescription.length} characters.` : "Missing. Apps fall back to the meta description or show nothing.", "Add og:description with one sentence on the benefit."),
    item(TEXT, "ogUrl", "og:url", meta.get("og:url") ? "pass" : "warn", meta.get("og:url") ? "Set." : "Missing.", "Add og:url with the page's main address so shares are counted together."),
    !image
      ? item(IMAGE, "ogImage", "og:image", "fail", rawImage ? "The image address isn't valid." : "Missing. The link shows without a picture.", "Add an og:image, 1200 × 630 pixels, with its full https:// address.")
      : !/^https?:\/\//i.test(rawImage ?? "")
        ? item(IMAGE, "ogImage", "og:image", "warn", "The address is relative. Several apps ignore it.", "Use the full https:// address of the image.")
        : item(IMAGE, "ogImage", "og:image", "pass", "Set with a full address."),
    ...(image && !imageData ? [item(IMAGE, "ogImageLoad", "Image loads", "warn", "We couldn't load it as a PNG, JPEG or WebP under 1 MB.", "Open the image address in a private window, and keep the file under 1 MB.")] : []),
    item(IMAGE, "card", "twitter:card", card === "summary_large_image" ? "pass" : "warn", card ? `Set to “${card.slice(0, 40)}”.` : "Missing.", "Use summary_large_image for the big picture on X."),
  ];

  return {
    url: url.toString(),
    host: url.hostname.replace(/^www\./, ""),
    title: (ogTitle ?? page.title).slice(0, 300),
    description: (ogDescription ?? meta.get("description") ?? "").slice(0, 600),
    imageUrl: image?.toString(),
    imageData,
    largeCard: card === "summary_large_image",
    items,
  };
}

/* ---------- redirects ---------- */

async function checkRedirects(input: string): Promise<RedirectReport> {
  // Without a scheme, start at http:// so the http → https step is part of the result.
  const url = toWebUrl(input, "http");
  if (!url) throw new CheckError("Enter a link, like example.com or https://example.com/page.");
  const hops: Hop[] = [];
  let stoppedBy: string | undefined;
  try {
    await safeFetch(url, { allowHttp: true, timeoutMs: 10_000, maxRedirects: 10, maxBytes: 1, onHop: (h) => hops.push(h) });
  } catch (err) {
    stoppedBy = explain(err);
    if (!hops.length) throw new CheckError(stoppedBy);
  }

  const GROUP = "Result";
  const last = hops[hops.length - 1];
  const steps = stoppedBy ? hops.length : hops.length - 1;
  const temporary = hops.filter((h) => [302, 303, 307].includes(h.status)).length;
  const items: CheckItem[] = [
    stoppedBy
      ? item(GROUP, "end", "Destination", "fail", `The chain breaks. ${stoppedBy}`, "Point the last redirect at a page that works.")
      : item(GROUP, "end", "Destination", last.status < 400 ? "pass" : "fail", `Ends with HTTP ${last.status}.`, "Point the link at a page that works."),
    item(GROUP, "length", "Chain length", steps <= 1 ? "pass" : steps <= 3 ? "warn" : "fail", steps === 0 ? "No redirects." : `${steps} redirect${steps === 1 ? "" : "s"}.`, "Send the first address straight to the final one. Each extra step slows visitors down."),
    item(GROUP, "type", "Redirect type", temporary ? "warn" : "pass", temporary ? `${temporary} temporary (302, 303 or 307).` : steps ? "All permanent." : "Nothing to check.", "Use 301 or 308 for moves that are permanent, so search engines update the address."),
    item(GROUP, "https", "Secure destination", last.url.startsWith("https:") ? "pass" : "fail", last.url.startsWith("https:") ? "Ends on HTTPS." : "Doesn't end on HTTPS.", "Redirect http:// to https://."),
  ];
  return { hops, stoppedBy, items };
}

/* ---------- email DNS ---------- */

/** Selectors used by common senders. DKIM records can't be listed, only looked up by name. */
const DKIM_SELECTORS = ["google", "default", "selector1", "selector2", "resend", "k1", "s1", "mail", "dkim", "zoho"];

async function checkEmail(input: string): Promise<EmailReport> {
  const domain = toDomain(input);
  if (!domain) throw new CheckError("Enter a domain or an email address, like example.com.");
  const resolver = new Resolver({ timeout: 2500, tries: 2 });

  /** Missing records are an answer; a resolver failure is not, and must not be reported as "missing". */
  const ask = async <T,>(query: Promise<T[]>, mustExist = false): Promise<T[]> => {
    try {
      return await query;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (mustExist && code === "ENOTFOUND") throw new CheckError("We couldn't find that domain. Check the spelling.");
      if (code === "ENODATA" || code === "ENOTFOUND") return [];
      throw new CheckError("The domain's DNS servers didn't answer. Please try again in a minute.");
    }
  };
  const txt = async (name: string) => (await ask(resolver.resolveTxt(name))).map((parts) => parts.join(""));

  // DMARC applies from the closest parent that publishes it: mail.app.example.com → example.com.
  const labels = domain.split(".");
  const parents = labels.slice(0, -1).map((_, i) => labels.slice(i).join(".")).slice(-4);

  const [mx, rootTxt, dmarcSets, dkimSets] = await Promise.all([
    ask(resolver.resolveMx(domain), true),
    txt(domain),
    Promise.all(parents.map(async (d) => ({ name: `_dmarc.${d}`, found: (await txt(`_dmarc.${d}`)).filter((r) => /^v=DMARC1\b/i.test(r)) }))),
    Promise.all(DKIM_SELECTORS.map(async (s) => ({ name: `${s}._domainkey.${domain}`, found: (await txt(`${s}._domainkey.${domain}`).catch(() => [])).filter((r) => /(^|;)\s*p=[^;\s]/i.test(r)) }))),
  ]);

  const GROUP = "Email records";
  const spf = rootTxt.filter((r) => /^v=spf1(\s|$)/i.test(r));
  const dmarc = dmarcSets.find((d) => d.found.length);
  const dkim = dkimSets.filter((d) => d.found.length);
  const hosts = mx.filter((m) => m.exchange).sort((a, b) => a.priority - b.priority);

  const spfItem = () => {
    if (!spf.length) return item(GROUP, "spf", "SPF", "fail", "No SPF record. Anyone can claim to send from this domain.", "Add a TXT record that lists your email provider. They give you the exact value.");
    if (spf.length > 1) return item(GROUP, "spf", "SPF", "fail", `${spf.length} SPF records. Receivers treat this as an error.`, "Merge them into one record with every include: in it.");
    if (/\+all\b|\sall\b/i.test(spf[0])) return item(GROUP, "spf", "SPF", "fail", "The record allows every server to send (+all).", "End the record with ~all or -all.");
    if (/[~-]all\b|\bredirect=/i.test(spf[0])) return item(GROUP, "spf", "SPF", "pass", "One record, and it limits who can send.");
    return item(GROUP, "spf", "SPF", "warn", "The record doesn't say what to do with other senders.", "End the record with ~all or -all.");
  };
  const dmarcItem = () => {
    if (!dmarc) return item(GROUP, "dmarc", "DMARC", "fail", "No DMARC record. Gmail and Yahoo require one from bulk senders.", `Add a TXT record at _dmarc.${domain}. Start with v=DMARC1; p=none; and a rua= address for reports.`);
    if (dmarc.found.length > 1) return item(GROUP, "dmarc", "DMARC", "fail", "More than one DMARC record, so receivers ignore them all.", "Keep a single DMARC record.");
    const policy = dmarc.found[0].match(/;\s*p\s*=\s*(none|quarantine|reject)/i)?.[1].toLowerCase();
    if (!policy) return item(GROUP, "dmarc", "DMARC", "fail", "The record has no valid policy (p=).", "Add p=none, p=quarantine or p=reject.");
    if (policy === "none") return item(GROUP, "dmarc", "DMARC", "warn", "Policy is “none”: it reports problems but blocks nothing.", "Once your reports look clean, move to p=quarantine, then p=reject.");
    return item(GROUP, "dmarc", "DMARC", "pass", `Policy is “${policy}”, so fake mail is stopped.`);
  };

  const items: CheckItem[] = [
    spfItem(),
    dkim.length
      ? item(GROUP, "dkim", "DKIM", "pass", `Signing key found (${dkim.map((d) => d.name.split(".")[0]).join(", ")}).`)
      : item(GROUP, "dkim", "DKIM", "warn", "No key under the common names we try. Your provider may use a different one.", "Check your email provider's domain page: DKIM should show as verified."),
    dmarcItem(),
    item(GROUP, "mx", "Receiving mail (MX)", hosts.length ? "pass" : "warn", hosts.length ? `Handled by ${hosts[0].exchange}.` : "No mail server, so replies to this domain bounce.", "Add your mailbox provider's MX records if you want to receive replies."),
  ];

  const records = [
    ...hosts.map((m) => ({ name: domain, type: "MX", value: `${m.priority} ${m.exchange}` })),
    ...spf.map((value) => ({ name: domain, type: "TXT", value })),
    ...(dmarc?.found ?? []).map((value) => ({ name: dmarc!.name, type: "TXT", value })),
    ...dkim.flatMap((d) => d.found.map((value) => ({ name: d.name, type: "TXT", value }))),
  ].slice(0, 25);
  return { domain, items, records };
}

/* ---------- entry point ---------- */

export const CHECKS: { [K in CheckName]: (input: string) => Promise<Reports[K]> } = {
  pack: checkPack,
  aifiles: checkAiFiles,
  sitemap: checkSitemap,
  kit: checkKit,
  site: checkSite,
  preview: checkPreview,
  redirects: checkRedirects,
  email: checkEmail,
};
