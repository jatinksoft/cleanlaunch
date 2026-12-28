import "server-only";
import { Resolver } from "node:dns/promises";
import { decodeEntities, metaMap, readBlocks, scanHtml, type Attrs, type PageText, type ScannedHtml } from "@/lib/html-scan";
import { MAX_PAGE_BYTES, safeFetch, type Hop, type SafeResponse } from "@/lib/safe-fetch";
import { fetchImageDataUrl, siteInfoFromHtml } from "@/lib/site-info";
import { scoreOf, toDomain, toWebUrl, type AiFilesReport, type BattleReport, type CheckItem, type CheckName, type CheckStatus, type EmailReport, type KitReport, type PackReport, type PreviewReport, type RedirectReport, type Reports, type SeoReport, type SiteReport, type SitemapReport } from "./checks";
import { aiFacts, trustCard } from "./ai-report";
import { aiFileItems, buildLlmsFull, llmsLinks, noSitemap, RETRY, sitemapLines, UNREAD } from "./ai-files";
import { compareKits } from "./battle";
import { analyseKit, bareHost, faqFromJsonLd, findFaq, keyPages, mentionsPrice, sameSite } from "./kit";
import { imageSize } from "./image-size";
import { isNoindex } from "./robots";
import { openPoints, packFiles, packScore } from "./pack";
import { seoBoard } from "./seo-board";
import { aiScore } from "./seo-report";
import { contentItems, descriptionItems, indexItems, outline, pageItems, robotsItems, schemaHas, schemaItems, sitemapItems, speedFacts, speedItems, tagItems, titleItems, type Crawl, type PageAudit, type Probe } from "./seo-audit";
import { detailItems, detailLists, loadedPictures, oldPictures } from "./seo-details";
import { LEGAL, schemaPages, schemaPagesItem } from "./seo-schema-pages";
import { isArchivePath, isPrivatePath, isWholeSitemap, MAX_SITEMAP_PAGES, pageKey, sitemapLinks, sitemapUrls } from "./sitemap";
import { fitsLength } from "./title";

/** A problem we can explain to the visitor. Anything else is logged and shown as a generic message. */
export class CheckError extends Error {
  constructor(message: string, readonly field?: "you" | "rival") {
    super(message);
  }
}

const item = (group: string, id: string, label: string, status: CheckStatus, detail: string, fix?: string): CheckItem => ({ group, id, label, status, detail, fix: status === "pass" ? undefined : fix });

/* ---------- shared: load a page ---------- */

/** "Prove you are human" pages answer 200: without this we would grade them as if they were the site. */
const BOT_CHECK = /^\s*(client challenge|just a moment|attention required|access denied|verify(ing)? (that )?you are (a )?human|are you (a robot|human)|(vercel )?security check(point)?|checking your browser|pardon our interruption|robot or human)/i;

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
  const page = scanHtml(res.body.toString("utf8"), ["html", "meta", "link", "h1", "img", "script", "iframe"]);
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
    const file = await safeFetch(new URL(path, base), { allowHttp: true, maxBytes: /sitemap|\.xml$/i.test(path) ? 512 * 1024 : 64 * 1024, timeoutMs: 5000 });
    const text = file.body.toString("utf8");
    if (file.status === 200) return /^\s*<(!doctype html|html)/i.test(text) ? null : text;
    return file.status === 404 || file.status === 410 ? null : undefined;
  } catch {
    return undefined;
  }
}

const MAX_NAMED_SITEMAPS = 20;

/** The sitemap at /sitemap.xml, or the first one named in robots.txt that opens. Null only when we are sure there is none. */
const findSitemap = (robots: string | null | undefined, root: string | null | undefined, base: URL) => shared(`sitemap ${base.origin}`, () => openSitemap(robots, root, base));

async function openSitemap(robots: string | null | undefined, root: string | null | undefined, base: URL): Promise<string | null | undefined> {
  if (typeof root === "string") return root;
  const named = sitemapLines(robots).filter((u) => URL.canParse(u, base));
  const first = named.length ? await rootFile(named[0], base) : null;
  if (typeof first === "string") return first;
  // Usually there is one, so the others wait until it turns out to be missing.
  const rest = await Promise.all(named.slice(1, MAX_NAMED_SITEMAPS).map((u) => rootFile(u, base)));
  const found = rest.find((text) => typeof text === "string");
  if (found) return found;
  return robots === undefined || root === undefined || first === undefined || rest.includes(undefined) || named.length > MAX_NAMED_SITEMAPS ? undefined : null;
}

const MAX_CHILD_SITEMAPS = 6;

/** Every address in a sitemap. An index of sitemaps (WordPress and most shops) is opened too. Null = we couldn't read all of it. */
async function allSitemapUrls(xml: string, base: URL): Promise<string[] | null> {
  if (!/<sitemapindex\b/i.test(xml)) return sitemapUrls(xml);
  const parts = [...xml.matchAll(/<loc>\s*([^<\s]{1,2000})\s*<\/loc>/gi)].map((m) => decodeEntities(m[1])).filter((u) => URL.canParse(u) && bareHost(new URL(u).hostname) === bareHost(base.hostname));
  if (!parts.length || parts.length > MAX_CHILD_SITEMAPS) return null;
  const lists = await Promise.all(parts.map(async (u) => sitemapUrls((await rootFile(u, base)) ?? "")));
  return lists.some((l) => !l) ? null : lists.flatMap((l) => l ?? []);
}

/** Everything that asks search engines to hold back: robots tags and the X-Robots-Tag header. */
const robotsDirectives = (meta: Map<string, string>, res: SafeResponse) => `${meta.get("robots") ?? ""},${meta.get("googlebot") ?? ""},${res.headers["x-robots-tag"] ?? ""}`.toLowerCase();

const isWhole = (res: SafeResponse) => res.body.length < MAX_PAGE_BYTES;
/** "We didn't find it" means nothing when the page was longer than we read. */
const LOOKS_AT_ALL = new Set(["h1", "text", "definition", "who", "price", "does", "start", "compare", "proof", "help", "faq", "headings", "insideLinks"]);
const onlySure = (items: CheckItem[], res: SafeResponse) => (isWhole(res) ? items : items.filter((i) => i.status === "pass" || !LOOKS_AT_ALL.has(i.id)));

/** Without the invisible 1 × 1 images that only count visitors. */
const pictures = (page: ScannedHtml) => page.tags("img").filter((i) => !(/^[01](px)?$/.test(i.width ?? "") && /^[01](px)?$/.test(i.height ?? "")));

const relLinks = (page: ScannedHtml, rel: string) => page.tags("link").filter((l) => (l.rel ?? "").toLowerCase().split(/\s+/).includes(rel));
const resolveUrl = (href: string | undefined, base: URL) => (href && URL.canParse(href, base) ? new URL(href, base) : undefined);

function titleItem(group: string, title: string): CheckItem {
  const n = title.length;
  if (!n) return item(group, "title", "Page title", "fail", "No <title> tag found.", "Add a title with your product name and what it does, about 30 to 60 characters.");
  const ok = fitsLength(title);
  return item(group, "title", "Page title", ok ? "pass" : "warn", `${n} characters: “${title.slice(0, 120)}”`, n < 15 ? "Say what the product does, not only its name." : "Your title tag is there and Google reads all of it, but search results show only about 60 characters. Keep the most important words in those.");
}

function descriptionItem(group: string, description: string): CheckItem {
  const n = description.length;
  if (!n) return item(group, "description", "Meta description", "fail", "No meta description found.", "Add one or two sentences (70 to 160 characters) that make someone want to click.");
  const ok = n >= 70 && n <= 165;
  return item(group, "description", "Meta description", ok ? "pass" : "warn", `${n} characters.`, n < 70 ? "Use the space: 70 to 160 characters works best." : "Search results usually cut this after about 160 characters.");
}

/** Does the share image load, and is it big and wide enough for a large card? Null when we can't tell. */
async function shareImageItem(group: string, src: URL | undefined): Promise<CheckItem | null> {
  if (!src) return null;
  const add = (status: CheckStatus, detail: string, fix: string) => item(group, "ogImageSize", "Share image size", status, detail, fix);
  try {
    // The size is near the start of the file; a photo may carry camera data before it.
    const res = await safeFetch(src, { accept: "image/*", allowHttp: true, maxBytes: 128 * 1024, timeoutMs: 5000 });
    if (res.status === 404 || res.status === 410) return add("fail", "The image address leads to a missing file, so shared links show no picture.", "Upload the image again or correct the address in og:image.");
    const size = res.status === 200 ? imageSize(res.body) : undefined;
    if (!size) return null;
    const shape = size.width / size.height;
    const wide = shape >= 1.7 && shape <= 2.1;
    const big = size.width >= 1200;
    return add(wide && big ? "pass" : "warn", `${size.width} × ${size.height} pixels${big ? "" : ", too small for a sharp large card"}${wide ? "" : big ? ", so apps crop it" : ", and apps crop it"}.`, "Use 1200 × 630 pixels. Our share image maker creates one.");
  } catch {
    return null;
  }
}

/* ---------- website checker ---------- */

/** True as well when we can't tell: never report a missing icon on a guess. */
async function hasFavicon(url: URL) {
  try {
    const r = await safeFetch(new URL("/favicon.ico", url), { allowHttp: true, maxBytes: 1, timeoutMs: 4000 });
    return r.status !== 404 && r.status !== 410 && !/text\/html/i.test(String(r.headers["content-type"] ?? ""));
  } catch {
    return true;
  }
}

async function checkSite(input: string): Promise<SiteReport> {
  const { res, page, meta } = await loadPage(input);
  const url = res.url;

  const ogImage = meta.get("og:image") ?? meta.get("twitter:image");
  const files = Promise.all([rootFile("/robots.txt", url), rootFile("/sitemap.xml", url)]).then(async ([robots, root]) => ({ robots, sitemap: await findSitemap(robots, root, url) }));
  const [{ robots, sitemap }, llms, imageItem] = await Promise.all([files, rootFile("/llms.txt", url), shareImageItem("Sharing", resolveUrl(ogImage, url))]);

  const SEARCH = "Search";
  const SHARE = "Sharing";
  const TRUST = "Trust and speed";
  const AI = "AI assistants";
  const items: CheckItem[] = [];

  const directives = robotsDirectives(meta, res);
  const hidden = isNoindex(directives);
  items.push(item(SEARCH, "indexable", "Visible to search engines", hidden ? "fail" : "pass", hidden ? "The page asks search engines not to list it (noindex)." : "No noindex rule asks search engines to leave it out.", "Remove the noindex robots tag or X-Robots-Tag header before you launch."));
  items.push(titleItem(SEARCH, page.title), descriptionItem(SEARCH, meta.get("description") ?? ""));

  const h1 = page.tags("h1").length;
  items.push(item(SEARCH, "h1", "Main heading", h1 === 1 ? "pass" : h1 ? "warn" : "fail", h1 === 1 ? "One H1 heading." : h1 ? `${h1} H1 headings.` : "No H1 heading in the page's HTML.", h1 ? "Keep one H1 for the main message and use H2 for sections." : "Add one H1 that says what you do. If JavaScript adds it later, render it on the server."));

  const canonical = resolveUrl(relLinks(page, "canonical")[0]?.href, url);
  const elsewhere = canonical && bareHost(canonical.hostname) !== bareHost(url.hostname);
  // Naming your own shop.acme.com can be a choice, so it is no mistake for sure.
  const sibling = elsewhere && sameSite(canonical.hostname, url.hostname);
  if (sibling) items.push(item(SEARCH, "canonical", "Canonical link", "warn", `It names ${canonical.toString().slice(0, 200)}, so Google lists that address and not this one.`, "Fine if that is what you want. If not, point it to this page's own address."));
  else items.push(item(SEARCH, "canonical", "Canonical link", elsewhere ? "fail" : canonical ? "pass" : "warn", elsewhere ? `It names another website: ${canonical.toString().slice(0, 200)}` : canonical ? canonical.toString() : "No canonical link found.", elsewhere ? "Point it to this page's own address. As it is, search engines may list the other website instead." : "Add <link rel=\"canonical\"> so duplicate URLs count as one page."));

  const images = pictures(page);
  // alt="" marks decoration; it does not describe anything, so it is counted apart (bug #23).
  const noAlt = images.filter((i) => i.alt === undefined).length;
  const emptyAlt = images.filter((i) => i.alt !== undefined && !String(i.alt).trim()).length;
  const described = images.length - noAlt - emptyAlt;
  const altStatus: CheckStatus = noAlt || (images.length > 0 && described === 0) ? "warn" : "pass";
  items.push(item(SEARCH, "alt", "Image descriptions", altStatus, images.length ? `${described} of ${images.length} images are described${emptyAlt ? `, ${emptyAlt} marked decorative (alt="")` : ""}${noAlt ? `, ${noAlt} have no alt` : ""}.` : "No images in the page's HTML.", "Describe each meaningful image in its alt text. Use alt=\"\" only for decoration."));

  items.push(item(SEARCH, "robots", "robots.txt", typeof robots === "string" ? "pass" : "warn", robots === undefined ? UNREAD : robots === null ? "Not found." : "Found.", robots === undefined ? RETRY : "Add a robots.txt file that links to your sitemap."));
  const isIndex = /<sitemapindex\b/i.test(sitemap ?? "");
  // Found is not enough: the addresses inside must be clean and must load (bug #22).
  const locs = [...(sitemap ?? "").matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
  const doubleSlash = locs.filter((l) => l.replace(/^https?:\/\//i, "").includes("//")).length;
  const sample = locs.slice(0, 3);
  const sampleBad = (await Promise.all(sample.map(async (l) => {
    try {
      const r = await safeFetch(l, { allowHttp: true, maxBytes: 1, timeoutMs: 5000, maxRedirects: 0 });
      return r.status === 404 || r.status === 410;
    } catch (err) {
      return (err as Error).message === "too_many_redirects"; // slow or refusing us is no mistake in the sitemap
    }
  }))).filter(Boolean).length;
  const sitemapProblem = doubleSlash ? `${doubleSlash} of ${locs.length} addresses contain "//".` : sampleBad ? `${sampleBad} of the first ${sample.length} ${isIndex ? "sitemaps it lists" : "addresses"} ${sampleBad === 1 ? "doesn't" : "don't"} load directly (error or redirect).` : "";
  // A long file is only partly here, so its number is a minimum.
  const total = `${isWholeSitemap(sitemap ?? "") ? "" : "over "}${locs.length} ${isIndex ? "sitemap" : locs.length === 1 ? "address" : "addresse"}${locs.length === 1 ? "" : "s"}`;
  const sitemapFound = !locs.length ? "Found." : `${isIndex ? `Found. It is a list of ${total}` : `Found, ${total}`}; ${locs.length === 1 ? "it loads" : "the first ones load"}.`;
  items.push(item(SEARCH, "sitemap", "Sitemap", typeof sitemap !== "string" || sitemapProblem ? "warn" : "pass", sitemap === undefined ? UNREAD : sitemap === null ? noSitemap(robots) : sitemapProblem || sitemapFound, sitemap === undefined ? RETRY : sitemapProblem ? `List each ${isIndex ? "sitemap" : "page"} once with its exact final address: no double slashes, no redirects.` : "Publish a sitemap.xml so new pages are found sooner."));

  const ogTitle = meta.get("og:title");
  const ogText = meta.get("og:description");
  items.push(item(SHARE, "ogText", "Share title and text", ogTitle && ogText ? "pass" : "warn", ogTitle && ogText ? "og:title and og:description are set." : `Missing ${[!ogTitle && "og:title", !ogText && "og:description"].filter(Boolean).join(" and ")}.`, "Add Open Graph tags so shared links show your own message."));
  items.push(item(SHARE, "ogImage", "Share image", ogImage ? "pass" : "fail", ogImage ? "A share image is set." : "Links to this page show no image.", "Add an og:image, 1200 × 630 pixels."));
  if (imageItem) items.push(imageItem);
  const card = meta.get("twitter:card");
  items.push(item(SHARE, "card", "X card", card ? "pass" : "warn", card ? `twitter:card is “${card.slice(0, 40)}”.` : "No twitter:card tag.", "Add twitter:card with the value summary_large_image."));
  const linkedIcon = page.tags("link").some((l) => /(^|\s)(icon|apple-touch-icon)(\s|$)/i.test(l.rel ?? ""));
  // Browsers and Google also look for /favicon.ico by themselves.
  const icon = linkedIcon || (await hasFavicon(url));
  items.push(item(SHARE, "icon", "Site icon", icon ? "pass" : "warn", linkedIcon ? "Linked in the page." : icon ? "Found at /favicon.ico." : "No icon is linked in the page or found at /favicon.ico.", "Link an icon so tabs, bookmarks and search results show your logo."));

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

  const sure = onlySure(items, res);
  return { url: url.toString(), score: scoreOf(sure), items: sure };
}

/** schema.org written into the tags instead of JSON-LD. */
const microdataTypes = (html: string) => [...new Set([...html.matchAll(/itemtype\s*=\s*["']https?:\/\/schema\.org\/([A-Za-z]{1,40})/gi)].map((m) => m[1]))];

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
    shareText: meta.get("og:description"),
    info: siteInfoFromHtml(html, url),
    image: resolveUrl(meta.get("og:image") ?? meta.get("twitter:image"), url)?.toString(),
    home,
    extra: [pricing, faqPage].filter((p) => p !== null),
    pricing,
    faq,
    unanswered: visible.unanswered,
    pages,
    robots,
    company: schemaHas(page.jsonLd).company,
    llms: llms === undefined ? undefined : llms !== null,
    schemaTypes: structuredTypes(page.jsonLd),
  });
  const present = { tags: [...meta.keys(), page.title && "title", relLinks(page, "canonical").length && "canonical"].filter((t) => typeof t === "string" && !!t).map(String), types: structuredTypes(page.jsonLd), company: schemaHas(page.jsonLd).company };
  const items = onlySure(report.items, res);
  return { ...report, items, present, score: scoreOf(items) };
}

/** A dead page must not end up in a file we make, nor count as the way to get help. */
function withoutDead(kit: KitReport, dead: Set<string>): KitReport {
  const gone = kit.pages.filter((p) => dead.has(pageKey(p.url)));
  if (!gone.length) return kit;
  const items = kit.items.map((i) => (i.id === "help" && i.status === "pass" && gone.some((p) => i.detail.includes(new URL(p.url).pathname)) ? { ...i, status: "warn" as const, detail: "The page you link to for this doesn't open.", fix: "Correct the link, or show an email address." } : i));
  return { ...kit, items, score: scoreOf(items), pages: kit.pages.filter((p) => !gone.includes(p)) };
}

/** The kit on its own: no crawl has opened its key pages, so ask for them here. */
async function checkKitPages(input: string): Promise<KitReport> {
  const kit = await checkKit(input);
  const dead = new Set<string>();
  await Promise.all(kit.pages.map(async ({ url }) => {
    try {
      const { status } = await safeFetch(url, { allowHttp: true, maxBytes: 1, timeoutMs: 4000 });
      if (status === 404 || status === 410) dead.add(pageKey(url));
    } catch {
      // Slow or refusing us: it may be fine for visitors.
    }
  }));
  return withoutDead(kit, dead);
}

/* ---------- AI website battle ---------- */

export async function checkBattle(you: string, rival: string): Promise<BattleReport> {
  const side = (input: string, field: "you" | "rival") => checkKit(input).catch((err: unknown) => {
    throw err instanceof CheckError ? new CheckError(err.message, field) : err;
  });
  const [a, b] = await Promise.all([side(you, "you"), side(rival, "rival")]);
  if (a.host === b.host) throw new CheckError("Enter two different websites.", "rival");
  return compareKits(a, b);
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
  // Only a clear "not found" counts: sites often answer 403 or 405 to a checker, or are slow, while the page is fine.
  const isMissing = (link: string) => safeFetch(link, { allowHttp: true, maxBytes: 1, timeoutMs: 4000 }).then((r) => r.status === 404 || r.status === 410, () => false);
  const [sitemap, missing, extra] = await Promise.all([
    findSitemap(robots, rootSitemap, url),
    Promise.all(sample.map(isMissing)),
    llmsFull === null ? Promise.all(keyPages(home, url).slice(0, FULL_PAGES).map(async (p) => ({ ...p, page: await readExtra(p.url) }))) : [],
  ]);

  const items = aiFileItems({
    path: url.pathname + url.search,
    robots,
    sitemap,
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

const CRAWL_PAGES = 59; // plus the page itself: the site says "up to 60"
const CRAWL_AT_ONCE = 6;
const CRAWL_REFUSALS = 3; // in a row: the site wants us to stop, and going on could get our server blocked
/** /jumpstart/ → /en-in/jumpstart/: a site that picks the visitor's country. Others land elsewhere, so it is no mistake. */
const isLanguageHop = (from: string, to: URL) => to.pathname.replace(/^\/[a-z]{2}([-_][a-z]{2})?(?=\/|$)/i, "").replace(/\/$/, "") === new URL(from).pathname.replace(/\/$/, "") && to.pathname !== new URL(from).pathname;
/** Opened before the rest: a big menu must not push these past the limit. */
const MAIN_PAGE = /^\/(?:[a-z]{2}\/)?(pricing|plans|features?|products?|services?|solutions|about(-us)?|contact(-us)?|blog|docs|faqs?)\/?$/i;
const CRAWL_START_UNTIL = 11_000; // the route may run 20 s, and a page may take 4 s

/** Follows links from the given page, a few at a time, and keeps the pages a search engine may list. */
const checkSitemap = async (input: string): Promise<SitemapReport> => (await crawlSite(input)).report;

async function crawlSite(input: string): Promise<{ report: SitemapReport; crawl: Crawl }> {
  const started = performance.now();
  const { res, page, meta } = await loadPage(input);
  const base = res.url;
  const [robots, rootSitemap] = await Promise.all([rootFile("/robots.txt", base), rootFile("/sitemap.xml", base)]);

  const seen = new Set<string>();
  const pages = new Map<string, { url: string; opened: boolean }>();
  const skipped: SitemapReport["skipped"] = [];
  const queue: string[] = [];
  const audits: PageAudit[] = [];
  const problems: Crawl["problems"] = [];
  const linkedFrom = new Map<string, string>();
  const flag = (url: string, kind: Crawl["problems"][number]["kind"], note: string) => problems.push({ url, kind, note, from: linkedFrom.get(url) });
  const audit = (url: string, whole: boolean, html: string, scan: ScannedHtml, m: Map<string, string>, text: PageText, listed: boolean) => {
    // A list of posts carries many dates: one alone is the page's own.
    const times = [...new Set([...html.matchAll(/<time\b[^>]{0,200}?datetime=["']([^"']{10,40})/gi)].map((t) => t[1]))];
    // A copy, or each short text would keep its whole page in memory.
    audits.push(JSON.parse(JSON.stringify({ url, whole, title: scan.title, description: m.get("description") ?? "", h1: scan.tags("h1").length, words: text.blocks.reduce((n, b) => n + b.text.split(/\s+/).filter(Boolean).length, 0), listed,
      heading: text.blocks.find((b) => b.tag === "h1")?.text.slice(0, 200) ?? "", types: [...new Set([...structuredTypes(scan.jsonLd), ...microdataTypes(html)])], schema: scan.jsonLd.map(prettyJson).join("\n\n").slice(0, 6000),
      image: resolveUrl(m.get("og:image"), new URL(url))?.toString(), published: m.get("article:published_time") ?? (times.length === 1 ? times[0] : undefined), modified: m.get("article:modified_time"), author: /^https?:/i.test(m.get("author") ?? "") ? undefined : m.get("author")?.slice(0, 100) } satisfies PageAudit)) as PageAudit);
  };
  const enqueue = (text: PageText, from: URL) => {
    // Links are resolved against the page they are on, then moved to the site's own address.
    const hrefs = text.links.flatMap((l) => (URL.canParse(l.href, from) ? [new URL(l.href, from).toString()] : []));
    for (const url of sitemapLinks(hrefs, base, robots ?? null)) {
      if (seen.size >= MAX_SITEMAP_PAGES || seen.has(pageKey(url))) continue;
      seen.add(pageKey(url));
      linkedFrom.set(url, from.toString());
      queue.push(url);
    }
  };
  /** Why a loaded page doesn't belong in a sitemap, or null when it does. */
  const problem = (r: SafeResponse, scan: ScannedHtml, m: Map<string, string>) => {
    if (isNoindex(robotsDirectives(m, r))) return { kind: "noindex" as const, note: "noindex", reason: "It asks search engines not to list it (noindex)." };
    const canonical = resolveUrl(relLinks(scan, "canonical")[0]?.href, r.url);
    return canonical && pageKey(canonical.toString()) !== pageKey(r.url.toString()) ? { kind: "canonical" as const, note: "names another page as the main one", reason: `It names another page as the main one: ${canonical.toString().slice(0, 200)}` } : null;
  };

  let refusals = 0;
  let stopped = false; // for good: a slow page that still arrives must not start it again
  const refused = (yes: boolean) => {
    refusals = yes ? refusals + 1 : 0;
    stopped ||= refusals >= CRAWL_REFUSALS;
  };
  async function visit(url: string) {
    let r: SafeResponse;
    try {
      r = await safeFetch(url, { accept: "text/html,application/xhtml+xml", allowHttp: true, timeoutMs: 4000 });
    } catch {
      refused(true);
      skipped.push({ url, reason: "It didn't load." });
      return;
    }
    refused([403, 429, 503].includes(r.status));
    if (r.status !== 200) {
      // 401, 403 and 429 are for us, not for visitors; a 5xx may be gone in a minute. Only a clear "not found" is a broken link.
      if (r.status === 404 || r.status === 410) flag(url, "broken", `HTTP ${r.status}`);
      return void skipped.push({ url, reason: `It answers with HTTP ${r.status}.` });
    }
    if (!(r.headers["content-type"] ?? "").includes("html")) return void skipped.push({ url, reason: "It isn't a web page." });
    if (pageKey(r.url.toString()) !== pageKey(url)) {
      // To a login or another website (a status page) is how those links work, not a detour.
      if (bareHost(r.url.hostname) === bareHost(base.hostname) && !isPrivatePath(r.url.pathname) && !isLanguageHop(url, r.url)) flag(url, "redirect", `redirects to ${r.url.pathname.slice(0, 100)}`);
      skipped.push({ url, reason: `It redirects to ${r.url.toString().slice(0, 200)}` });
      return;
    }
    const html = r.body.toString("utf8");
    const scan = scanHtml(html, ["html", "meta", "link", "h1"]);
    if (BOT_CHECK.test(scan.title)) {
      refused(true);
      skipped.push({ url, reason: "It showed our checker a bot check instead of the page." });
      return;
    }
    const m = metaMap(scan);
    const text = readBlocks(html);
    const wrong = problem(r, scan, m);
    audit(url, isWhole(r), html, scan, m, text, !wrong);
    if (wrong) {
      flag(url, wrong.kind, wrong.note);
      skipped.push({ url, reason: wrong.reason });
    } else pages.set(pageKey(url), { url: base.origin + r.url.pathname, opened: true });
    enqueue(text, r.url);
  }

  const first = base.origin + base.pathname;
  seen.add(pageKey(first));
  const homeHtml = res.body.toString("utf8");
  const home = readBlocks(homeHtml);
  const wrong = problem(res, page, meta);
  audit(first, isWhole(res), homeHtml, page, meta, home, !wrong);
  if (wrong) {
    flag(first, wrong.kind, wrong.note);
    skipped.push({ url: first, reason: wrong.reason });
  } else pages.set(pageKey(first), { url: first, opened: true });
  enqueue(home, base);

  const listed = findSitemap(robots, rootSitemap, base).then(async (xml) => ({ xml, known: typeof xml === "string" ? await allSitemapUrls(xml, base) : null }));
  // A new page starts as soon as one ends, so a slow page holds up nobody else.
  const active = new Set<Promise<void>>();
  let opened = 0;
  let fromSitemap = false;
  const mayOpen = () => !stopped && opened < CRAWL_PAGES && performance.now() - started < CRAWL_START_UNTIL;
  for (;;) {
    queue.sort((a, b) => Number(MAIN_PAGE.test(new URL(b).pathname)) - Number(MAIN_PAGE.test(new URL(a).pathname)));
    while (queue.length && active.size < CRAWL_AT_ONCE && mayOpen()) {
      opened++;
      const visiting: Promise<void> = visit(queue.shift()!).finally(() => active.delete(visiting));
      active.add(visiting);
    }
    if (active.size) {
      await Promise.race(active);
      continue;
    }
    if (queue.length || fromSitemap || !mayOpen()) break;
    // Out of links: open pages only the sitemap names. Menus built with JavaScript show us no links at all.
    fromSitemap = true;
    for (const url of sitemapLinks((await listed).known ?? [], base, robots ?? null)) {
      if (queue.length >= CRAWL_PAGES - opened) break;
      if (seen.has(pageKey(url))) continue;
      seen.add(pageKey(url));
      queue.push(url);
    }
  }
  for (const url of queue) pages.set(pageKey(url), { url, opened: false });

  const list = [...pages.values()].filter((p) => !isArchivePath(new URL(p.url).pathname)).sort((a, b) => a.url.localeCompare(b.url));
  const { xml, known } = await listed;
  const keys = new Set(known?.map(pageKey));
  const severalSitemaps = sitemapLines(robots).length > 1;
  const report: SitemapReport = {
    url: base.toString(),
    pages: list,
    skipped,
    existing: xml === null ? undefined : { unread: xml === undefined || undefined, count: known?.length ?? 0, // With several sitemaps in robots.txt we read one: the others may name these pages. Nobody misses a legal page, and Google finds the home page by itself.
      missing: known && !severalSitemaps ? list.filter((p) => !keys.has(pageKey(p.url)) && new URL(p.url).pathname !== "/" && !LEGAL.test(new URL(p.url).pathname)).map((p) => p.url) : undefined },
  };
  return { report, crawl: { pages: audits, found: list.length + skipped.length, problems } };
}

/* ---------- SEO growth kit ---------- */

/** All four checks together. Only the first must work: it says what the page is; the others may fail alone. */
async function growthChecks(input: string) {
  const optional = <T>(run: Promise<T>) => run.catch((err: unknown) => {
    if (!(err instanceof CheckError)) console.error("[tools] pack part", err);
    return undefined;
  });
  const [kit, site, aifiles, crawled] = await Promise.all([checkKit(input), optional(checkSite(input)), optional(checkAiFiles(input)), optional(crawlSite(input))]);
  const dead = new Set(crawled?.crawl.problems.filter((p) => p.kind === "broken").map((p) => pageKey(p.url)));
  return { kit: withoutDead(kit, dead), site, aifiles, sitemap: crawled?.report, crawl: crawled?.crawl };
}

async function checkPack(input: string): Promise<PackReport> {
  const all = await growthChecks(input);
  const { kit, site, aifiles, sitemap } = all;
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

/* ---------- SEO dashboard ---------- */

/**
 * Which pictures really arrive in an old format. A host may send WebP for "photo.jpg", so ask for one picture
 * per host the way a browser does. Undefined = a host didn't answer clearly.
 */
async function sentAsOld(html: string, images: Attrs[], base: URL): Promise<string[] | undefined> {
  const byHost = new Map<string, string[]>();
  for (const s of oldPictures(html, images)) {
    if (!URL.canParse(s, base)) continue;
    const { host } = new URL(s, base);
    byHost.set(host, [...(byHost.get(host) ?? []), s]);
  }
  if (byHost.size > 3) return undefined;
  const found = await Promise.all([...byHost.values()].map(async (list) => {
    try {
      const r = await safeFetch(new URL(list[0], base), { allowHttp: true, accept: "image/avif,image/webp,*/*;q=0.8", maxBytes: 1, timeoutMs: 4000 });
      const type = String(r.headers["content-type"] ?? "");
      return r.status !== 200 ? undefined : /webp|avif/i.test(type) ? [] : /image\/(jpe?g|png|bmp)/i.test(type) ? list : undefined;
    } catch {
      return undefined;
    }
  }));
  return found.some((l) => !l) ? undefined : found.flatMap((l) => l ?? []);
}

/** Where an address leads. "none" = nothing answers there; undefined = we couldn't tell. */
async function probe(address: string, read = false): Promise<Probe> {
  try {
    const r = await safeFetch(address, { allowHttp: true, maxBytes: read ? 16 * 1024 : 1, timeoutMs: 4000, maxRedirects: 4 });
    if (read && BOT_CHECK.test(scanHtml(r.body.toString("utf8"), []).title)) return undefined;
    return { status: r.status, url: r.url.toString() };
  } catch (err) {
    const { code = "" } = err as { code?: string };
    return code === "ENOTFOUND" || code === "ENODATA" || code === "ECONNREFUSED" ? "none" : undefined;
  }
}

/** example.com ↔ www.example.com. None for app.example.com: a www before that is not expected. */
function wwwTwin(host: string) {
  if (host.startsWith("www.")) return host.slice(4);
  return /^[^.]+\.([a-z]{2,}|(co|com|org|net|gov|ac)\.[a-z]{2})$/i.test(host) ? `www.${host}` : undefined;
}

/** The checks of the growth kit, plus the files as they are now. Everything loads once: see shared(). */
const checkSeo = async (input: string): Promise<SeoReport> => (await readSite(input)).report;

/** The AI report: the same reading of the site, sorted and scored for assistants. */
async function checkAi(input: string): Promise<SeoReport> {
  const { report, kit, robots, meta, res } = await readSite(input);
  const rules = (...names: string[]) => [...names.map((n) => meta.get(n)), res.headers["x-robots-tag"]].filter(Boolean).join(",").toLowerCase();
  const [google, bing] = [rules("robots", "googlebot"), rules("robots", "bingbot")];
  const html = res.body.toString("utf8");
  const paths = readBlocks(html).links.flatMap(({ href }) => { const u = resolveUrl(href, res.url); return u && sameSite(u.hostname, res.url.hostname) ? [u.origin + u.pathname] : []; });
  const seen = { kit, robots, html, paths, path: res.url.pathname + res.url.search, noindex: { google: isNoindex(google), bing: isNoindex(bing) }, noSnippet: /\bnosnippet\b|max-snippet:\s*0\b/.test(google), whole: isWhole(res) };
  const cards = [...report.cards.filter((c) => c.id !== "tags"), trustCard(seen)];
  const ai = aiFacts(seen);
  return { ...report, cards, score: aiScore(cards, !!ai.closed), ai };
}

async function readSite(input: string) {
  const files = loadPage(input).then(async ({ res: { url } }) => {
    const [robots, llms, llmsFull, facts, root] = await Promise.all(["/robots.txt", "/llms.txt", "/llms-full.txt", "/facts.json", "/sitemap.xml"].map((path) => rootFile(path, url)));
    return { robots, llms, llmsFull, facts, sitemap: await findSitemap(robots, root, url) };
  });
  const probes = loadPage(input).then(async ({ res: { url } }) => {
    const twin = wwwTwin(url.host);
    const [http, other, lost] = await Promise.all([probe(`http://${url.host}/`), twin ? probe(`${url.protocol}//${twin}/`) : undefined, probe(`${url.origin}/no-such-page-${url.host.length}x7q`, true)]);
    return { http, twin: twin ? { host: twin, probe: other } : undefined, lost };
  });
  const formats = loadPage(input).then(({ res, page }) => sentAsOld(res.body.toString("utf8"), pictures(page), res.url));
  const [{ page, meta, res }, { crawl, ...parts }, found, answers, oldImages] = await Promise.all([loadPage(input), growthChecks(input), files, probes, formats]);
  const canonicals = relLinks(page, "canonical").flatMap((l) => resolveUrl(l.href, res.url)?.toString() ?? []);
  const canonical = relLinks(page, "canonical")[0]?.href;
  const html = res.body.toString("utf8");
  const home = readBlocks(html);
  const images = pictures(page);
  const spare = page.tags("noscript img");
  const styles = relLinks(page, "stylesheet");
  const speed = { url: res.url, headers: res.headers, bytes: res.body.length, whole: isWhole(res), viewport: meta.get("viewport") ?? "", images, scripts: page.tags("script"), styles, iframes: page.tags("iframe") };
  const assets = [...speed.scripts.map((s: Attrs) => s.src), ...styles.map((s) => s.href)].flatMap((h) => { const u = resolveUrl(h, res.url); return u?.host === res.url.host && !/^\/(cdn-cgi|checkouts|cdn\/shop)\//.test(u.pathname) ? [u.pathname + u.search] : []; });
  const microdata = microdataTypes(html);
  const otherPages = schemaPages(crawl?.pages ?? [], res.url.toString(), { name: parts.kit.name, url: parts.kit.url, logo: parts.kit.logo });
  const headEnd = html.search(/<\/head/i);
  const details = {
    url: res.url, html, whole: isWhole(res), elements: page.elements, headScripts: headEnd > 0 ? scanHtml(html.slice(0, headEnd), ["script"]).tags("script") : [], headers: res.headers,
    title: page.title, english: parts.kit.english, home, images, spare, scripts: speed.scripts, styles, metas: page.tags("meta"), crawl, oldImages,
  };
  const more = detailItems(details);
  const lists = detailLists(details);
  const names = [parts.kit.name, bareHost(res.url.hostname).split(".")[0]];
  const xml = found.sitemap;
  const shown = [...meta].filter(([key]) => /^(robots|og:|twitter:)/.test(key)).slice(0, 30);
  const board = seoBoard({
    ...parts,
    extra: {
      index: indexItems({ url: res.url, canonicals, ...answers, hreflang: relLinks(page, "alternate").filter((l) => l.hreflang) }).concat(more.index),
      pages: crawl ? pageItems(crawl) : [],
      speed: [...speedItems(speed), ...more.speed],
      content: onlySure([...contentItems(home, images, res.url), ...more.content].filter((i) => !!i), res),
      robots: typeof found.robots === "string" ? robotsItems(found.robots, res.url.pathname + res.url.search, assets) : [],
      sitemap: typeof xml === "string" ? sitemapItems(xml, res.url, crawl, Date.now()) : [],
      title: titleItems(page.title, names, res.url.toString(), crawl),
      description: descriptionItems(meta.get("description") ?? "", page.title, res.url.toString(), crawl),
      tags: tagItems(meta, resolveUrl(canonical, res.url), res.url),
      schema: schemaItems({ blocks: page.jsonLd, microdata, host: res.url.host, siteName: meta.get("og:site_name"), socials: Object.values(parts.kit.socials), text: home.blocks.map((b) => b.text).join(" ") }),
    },
    now: {
      index: [`address: ${res.url}`, canonical && `canonical: ${canonical}`, `robots: ${robotsDirectives(meta, res).split(",").map((s) => s.trim()).filter(Boolean).join(", ") || "no rule, so listing is allowed"}`].filter(Boolean).join("\n"),
      pages: crawl?.pages.map((p) => `${new URL(p.url).pathname}\n    ${p.title || "(no title)"}`).join("\n") ?? "",
      speed: speedFacts(speed, res.status, res.hops[res.hops.length - 1].ms),
      content: outline(home),
    },
    microdata: microdata.length > 0,
    jsonLd: page.jsonLd,
    llmsLinked: typeof found.llms === "string" && llmsLinks(found.llms, res.url).length > 0,
    schemaPages: otherPages,
    schemaPagesItem: schemaPagesItem(otherPages),
    files: found,
    path: res.url.pathname + res.url.search,
    title: page.title.slice(0, 1000),
    description: (meta.get("description") ?? "").slice(0, 2000),
    head: [canonical && `canonical: ${canonical}`, ...shown.map(([key, value]) => `${key}: ${value}`)].filter(Boolean).join("\n").slice(0, 8000),
    schema: page.jsonLd.map(prettyJson).join("\n\n"),
  });
  const report: SeoReport = {
    ...board,
    cards: board.cards.map((c) => ({ ...c, items: c.items.map((i) => (lists[i.id]?.length ? { ...i, lists: lists[i.id] } : i)) })),
    facts: {
      at: new Date().toISOString(), ms: res.hops[res.hops.length - 1].ms, kb: Math.round(res.body.length / 1024), secure: res.url.protocol === "https:",
      files: new Set([...speed.scripts.map((s) => s.src), ...styles.map((s) => s.href)].filter(Boolean)).size + loadedPictures(images, spare).length, title: page.title.trim().slice(0, 300), description: (meta.get("description") ?? "").slice(0, 500),
      sitemapPages: typeof xml === "string" && xml.length < 500_000 && !/<sitemapindex\b/i.test(xml) ? (xml.match(/<loc\b/gi) ?? []).length : undefined,
    },
  };
  return { report, kit: parts.kit, robots: found.robots, meta, res };
}

function prettyJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text.trim(); // broken JSON is shown as it is
  }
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

export const CHECKS: { [K in Exclude<CheckName, "battle" | "speed">]: (input: string) => Promise<Reports[K]> } = {
  pack: checkPack,
  ai: checkAi,
  seo: checkSeo,
  aifiles: checkAiFiles,
  sitemap: checkSitemap,
  kit: checkKitPages,
  site: checkSite,
  preview: checkPreview,
  redirects: checkRedirects,
  email: checkEmail,
};
