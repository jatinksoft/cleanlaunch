import type { Attrs, PageText } from "@/lib/html-scan";
import type { CheckItem, CheckStatus, KitReport } from "./checks";
import { mainBlocks, sameSite } from "./kit";
import { parseRobots, robotsVerdict } from "./robots";
import { isCompanyType, isLocalType } from "./schema-types";
import { pageKey, sitemapUrls } from "./sitemap";
import { allCaps, fitsWidth, hasName, MAX_TITLE_PX, titleWidth } from "./title";

/**
 * The detailed checks behind the SEO dashboard. Pure: the caller loads everything.
 * A check that can't be sure returns nothing: a wrong warning costs the maker more than a missing one.
 */

type Item = CheckItem | undefined;
const item = (id: string, label: string, status: CheckStatus, detail: string, fix = ""): CheckItem => ({ group: "", id, label, status, detail: detail.slice(0, 600), fix: status === "pass" ? undefined : fix });

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");
const clip = (s: string, n = 80) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const path = (url: string) => clip(URL.canParse(url) ? new URL(url).pathname : url, 100);
const some = (list: string[], n = 5) => `${list.slice(0, n).join(", ")}${list.length > n ? ` and ${list.length - n} more` : ""}`;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ---------- schema ---------- */

type Node = Record<string, unknown>;
const isNode = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);
const has = (n: Node, key: string) => key.split("|").some((k) => Object.hasOwn(n, k) && n[k] !== null && n[k] !== "" && !(Array.isArray(n[k]) && !n[k].length));
const typesOf = (n: Node) => [n["@type"]].flat().filter((t): t is string => typeof t === "string").map((t) => t.replace(/^https?:\/\/schema\.org\//, ""));

/** Without these the block can't be used. "a|b" = one of them. */
const NEEDED: Record<string, string[]> = {
  Organization: ["name"], LocalBusiness: ["name", "address"], WebSite: ["name", "url"], SoftwareApplication: ["name"], Product: ["name"],
  Offer: ["price|priceSpecification", "priceCurrency|priceSpecification"], AggregateOffer: ["lowPrice", "priceCurrency"],
  AggregateRating: ["ratingValue", "reviewCount|ratingCount"], Review: ["author", "reviewRating"],
  FAQPage: ["mainEntity"], Question: ["name", "acceptedAnswer|suggestedAnswer"], BreadcrumbList: ["itemListElement"], ItemList: ["itemListElement"],
  VideoObject: ["name", "thumbnailUrl", "uploadDate"], Event: ["name", "startDate", "location"], JobPosting: ["title", "description", "datePosted", "hiringOrganization"], Recipe: ["name", "image"],
};
/** Worth adding when it is true. Only asked of top-level blocks: a publisher inside an article may stay short. */
const USEFUL: Record<string, string[]> = {
  Organization: ["url", "logo", "description", "sameAs"], LocalBusiness: ["telephone", "url", "openingHoursSpecification|openingHours"],
  SoftwareApplication: ["description", "applicationCategory", "operatingSystem", "offers"], Product: ["image", "description", "offers"],
  Article: ["headline", "image", "datePublished", "author"],
};
const SAME_AS: Record<string, string> = {
  WebApplication: "SoftwareApplication", MobileApplication: "SoftwareApplication", VideoGame: "SoftwareApplication",
  BlogPosting: "Article", NewsArticle: "Article", TechArticle: "Article",
};
const COMPANY = new Set(["Organization", "LocalBusiness", "SoftwareApplication", "Product"]);
const kindOf = (t: string) => SAME_AS[t] ?? (isLocalType(t) ? "LocalBusiness" : isCompanyType(t) ? "Organization" : t);
const PLACEHOLDER = /\b(lorem ipsum|your (company|business|website|name|product) (name|here)|example\.(com|org)|todo:|localhost|127\.0\.0\.1)/i;

const nodesOf = (data: unknown) => [data].flat().filter(isNode).flatMap((r) => [r, ...[r["@graph"] ?? []].flat()]).filter(isNode);
const ABOUT_SITE = /^(WebSite|WebPage|CollectionPage|AboutPage|ContactPage)$/;
/** The company named inside a block about the website itself: {"@type":"WebSite","publisher":{…}}. */
const companiesInside = (nodes: Node[]) =>
  nodes.filter((n) => typesOf(n).some((t) => ABOUT_SITE.test(t))).flatMap((n) => ["publisher", "about", "mainEntity", "copyrightHolder"].flatMap((k) => [n[k]].flat())).filter(isNode).filter((n) => isCompany(n) && has(n, "name") && has(n, "url|logo|sameAs"));

function readSchema(blocks: string[]) {
  const top: Node[] = [];
  const all: Node[] = [];
  const broken: number[] = [];
  /** Offers that only name a service, as in an agency's catalog: Google asks for a price only on something you can buy. */
  const unpriced = new Set<Node>();
  let foreign = 0;
  const walk = (v: unknown, depth: number, sold = false) => {
    if (depth > 8 || all.length > 2000) return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1, sold));
    if (!isNode(v)) return;
    if (typesOf(v).length) all.push(v);
    if (!sold && typesOf(v).includes("Offer")) unpriced.add(v);
    const sells = typesOf(v).some((t) => ["Product", "SoftwareApplication"].includes(kindOf(t)));
    for (const key of Object.keys(v)) if (typeof v[key] === "object") walk(v[key], depth + 1, sells && key === "offers");
  };
  blocks.forEach((text, i) => {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return void broken.push(i + 1);
    }
    const roots = [data].flat().filter(isNode);
    if (roots.some((r) => !/schema\.org/i.test(JSON.stringify(r["@context"] ?? "")))) foreign++;
    top.push(...nodesOf(data).filter((n) => typesOf(n).length));
    walk(data, 0);
  });
  return { top, inside: companiesInside(top), all, unpriced, broken, foreign };
}

const isCompany = (n: Node) => typesOf(n).some((t) => ["Organization", "LocalBusiness"].includes(kindOf(t)));
/** By network, not by address: one company page can have two addresses. */
const profile = (s: string) => s.toLowerCase().replace(/^https?:\/\/([a-z]{2,3}\.)?(www\.)?/, "").replace(/^twitter\.com/, "x.com").split("/")[0];

/** What the page's JSON-LD describes already, so we never add a second description of it. */
export function schemaHas(blocks: string[]) {
  const { top, inside, broken } = readSchema(blocks);
  // A company block with a typing mistake needs a repair, not a second block next to it.
  const damaged = broken.some((n) => [...blocks[n - 1].matchAll(/"@type"\s*:\s*"(\w{1,40})"/g)].some((m) => isCompanyType(m[1])));
  return { company: damaged || inside.length > 0 || top.some(isCompany), website: top.some((n) => typesOf(n).includes("WebSite")), types: [...new Set(top.flatMap(typesOf))] };
}

/** The site's own company block with facts it lacks and the page states. Everything in it stays as it is. */
export function completeCompany(blocks: string[], facts: { logo?: string; description: string; socials: string[] }): { block: Node; added: string[] } | undefined {
  for (const text of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      continue;
    }
    const nodes = nodesOf(data);
    const org = nodes.find(isCompany) ?? companiesInside(nodes)[0];
    if (!org) continue;
    const added: string[] = [];
    const fill = (key: string, value: unknown) => { if (value && !has(org, key)) { org[key] = value; added.push(key); } };
    fill("description", facts.description);
    fill("logo", facts.logo);
    const known = [org.sameAs ?? []].flat().filter((v): v is string => typeof v === "string");
    const fresh = facts.socials.filter((s) => !known.some((k) => profile(k) === profile(s)));
    if (fresh.length) {
      org.sameAs = [...known, ...fresh];
      added.push("sameAs");
    }
    return added.length ? { block: isNode(data) || Array.isArray(data) ? (data as Node) : org, added } : undefined;
  }
  return undefined;
}

export type SchemaInput = { blocks: string[]; /** schema.org written into the HTML tags instead. */ microdata: string[]; host: string; siteName?: string; socials: string[]; text: string };

export function schemaItems({ blocks, microdata, host, siteName, socials, text }: SchemaInput): Item[] {
  if (!blocks.length) {
    return microdata.length
      ? [item("schema", "Structured data", "pass", `Found as microdata in your HTML: ${some(microdata)}. We check details only in JSON-LD, the format Google recommends.`)]
      : [item("schema", "Structured data", "warn", "None found.", "Add the block we made. It describes your company and product.")];
  }
  const { top, inside, all, unpriced, broken, foreign } = readSchema(blocks);
  const own = [...top, ...inside];
  const types = [...new Set(top.flatMap(typesOf))];
  const main = own.filter((n) => typesOf(n).some((t) => COMPANY.has(kindOf(t))));
  const gaps = (nodes: Node[], rules: Record<string, string[]>) => {
    const found = new Map<string, Set<string>>();
    for (const n of nodes) for (const [at, t] of typesOf(n).entries()) {
      // ["NewsMediaOrganization", "Organization"] is one company, not two.
      if (!Object.hasOwn(rules, kindOf(t)) || typesOf(n).findIndex((x) => kindOf(x) === kindOf(t)) !== at) continue;
      for (const key of rules[kindOf(t)]) if (!has(n, key)) found.set(t, (found.get(t) ?? new Set()).add(key.replace("|", " or ")));
    }
    return [...found].map(([t, keys]) => `${clip(t, 40)}: ${[...keys].join(", ")}`);
  };
  // {"@type":"Organization","@id":"…"} only points at the full block elsewhere.
  const full = all.filter((n) => !unpriced.has(n) && Object.keys(n).some((k) => !k.startsWith("@")));
  // A business named inside another block ("provider": a dentist) may stay short: its address belongs in its own block.
  const nested = full.filter((n) => !top.includes(n));
  const needed = [...gaps(full.filter((n) => top.includes(n)), NEEDED), ...gaps(nested, { ...NEEDED, LocalBusiness: ["name"] })];
  const useful = gaps(own.filter((n) => full.includes(n)), USEFUL);

  const links = full.flatMap((n) => ["url", "logo", "image"].flatMap((k) => [n[k]].flat().map((v) => ({ type: typesOf(n)[0], key: k, value: isNode(v) ? v.url : v }))).filter((l): l is { type: string; key: string; value: string } => typeof l.value === "string"));
  const relative = links.filter((l) => l.value && !/^(\/\/|[a-z][a-z0-9+.-]*:)/i.test(l.value));
  const org = own.find(isCompany);
  const orgUrl = typeof org?.url === "string" && URL.canParse(org.url) ? new URL(org.url) : undefined;
  const wrongHost = orgUrl && !sameSite(orgUrl.hostname, host);
  const placeholder = !/^example\./.test(bare(host)) && PLACEHOLDER.exec(blocks.join("\n"))?.[0];

  const sameAs = new Set(own.flatMap((n) => [n.sameAs].flat()).filter((v): v is string => typeof v === "string").map(profile));
  const unlinked = socials.filter((s) => !sameAs.has(profile(s)));
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const orgName = typeof org?.name === "string" ? org.name : undefined;
  const otherName = orgName && siteName && !plain(orgName).includes(plain(siteName)) && !plain(siteName).includes(plain(orgName));
  const ratings = all.filter((n) => typesOf(n).includes("AggregateRating")).map((n) => String(n.ratingValue ?? "")).filter(Boolean);
  const unseen = ratings.filter((r) => !text.includes(r) && !text.includes(r.replace(".", ",")) && !text.includes(String(Number(r))));

  return [
    item("schemaValid", "Can be read", broken.length ? "fail" : "pass", broken.length ? `Block ${some(broken.map(String))} of ${blocks.length} isn't valid JSON, so search engines skip it.` : `${count(blocks.length, "block")}: ${some(types, 6) || "no types"}.`, "Look for a missing or extra comma, quote or bracket in that block."),
    foreign ? item("schemaContext", "Written for schema.org", "fail", `${count(foreign, "block has", "blocks have")} no schema.org @context.`, 'Start each block with "@context": "https://schema.org".') : undefined,
    // The block we can't read may be the one that says it.
    broken.length && !main.length ? undefined : item("schema", "Says who you are", main.length ? "pass" : "warn", main.length ? `Found ${some([...new Set(main.flatMap(typesOf))])}.` : "Nothing describes your company or product.", "Add an Organization, or a LocalBusiness if people visit you."),
    item("schemaNeeded", "Nothing required is missing", needed.length ? "fail" : "pass", needed.length ? `Missing in ${some(needed)}.` : "Every block we know has its required fields.", "Add these fields, or remove the block. Google ignores it without them."),
    main.length || useful.length ? item("schemaUseful", "Complete", useful.length ? "warn" : "pass", useful.length ? `Could also have ${some(useful)}.` : "The useful fields are filled in.", "Add those that are true for you. Never invent a price, rating or profile.") : undefined,
    item("schemaLinks", "Links inside it", wrongHost ? "fail" : relative.length ? "warn" : "pass", wrongHost ? `Your company's url is ${clip(orgUrl.toString())}, another website.` : relative.length ? `Not full addresses: ${some(relative.map((l) => `${l.type} ${l.key}`))}.` : "Full addresses on your own website.", "Use full https:// addresses that open on your website."),
    placeholder ? item("schemaSample", "Left-over sample text", "fail", `It still contains “${placeholder}”.`, "Replace it with your own details.") : undefined,
    otherName ? item("schemaName", "One name everywhere", "warn", `The schema says “${clip(orgName, 60)}”, your share tags say “${clip(siteName, 60)}”.`, "Use the same brand name in both, so Google shows the right one.") : undefined,
    org && socials.length ? item("schemaSocial", "Your profiles", unlinked.length ? "warn" : "pass", unlinked.length ? `Your page links to ${some(unlinked, 4)}, but sameAs doesn't.` : "Your social profiles are listed in sameAs.", "Add them to sameAs. It ties your profiles to your brand.") : undefined,
    unseen.length ? item("schemaRating", "Rating is visible", "warn", `The schema claims a rating of ${unseen[0]}, but we don't see it in the page's text.`, "Show the same rating on the page. Google can penalise ratings visitors can't see.") : undefined,
  ];
}

/* ---------- robots.txt ---------- */

const KNOWN = new Set(["user-agent", "allow", "disallow", "sitemap", "crawl-delay", "host", "clean-param", "content-signal", "content-usage", "license", "request-rate", "visit-time", "schemamap"]);

export function robotsItems(text: string, pagePath: string, assets: string[]): Item[] {
  const odd: string[] = [];
  let agent = false;
  text.replace(/^\uFEFF/, "").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.split("#", 1)[0].trim();
    if (!line) return;
    const at = line.indexOf(":");
    const key = (at < 0 ? line : line.slice(0, at)).trim().toLowerCase();
    if (key === "user-agent") agent = true;
    if (at < 0) odd.push(`line ${i + 1} has no colon`);
    else if (key === "noindex") odd.push(`line ${i + 1}: Google doesn't support noindex here`);
    else if (!KNOWN.has(key)) odd.push(`line ${i + 1}: “${clip(key, 30)}” isn't a known rule`);
    else if ((key === "allow" || key === "disallow") && !agent) odd.push(`line ${i + 1} comes before any User-agent`);
    else if (key === "sitemap" && !/^https?:\/\//i.test(line.slice(at + 1).trim())) odd.push(`line ${i + 1}: the sitemap needs a full address`);
  });
  const groups = parseRobots(text);
  const shut = ["Googlebot", "Bingbot"].filter((b) => !robotsVerdict(groups, b, pagePath).allowed);
  const hidden = assets.filter((p) => !robotsVerdict(groups, "Googlebot", p).allowed);
  return [
    item("robotsGoogle", "Google and Bing", shut.length ? "fail" : "pass", shut.length ? `${shut.join(" and ")} may not read this page.` : "Both may read this page.", "Remove the Disallow rule that covers this page."),
    item("robotsLines", "Every line is valid", odd.length ? "warn" : "pass", odd.length ? `${some(odd, 4)}.` : "No mistakes found.", "Correct or remove these lines. Crawlers skip what they don't understand."),
    assets.length ? item("robotsAssets", "Styles and scripts", hidden.length ? "warn" : "pass", hidden.length ? `Google may not load ${count(hidden.length, "file")} this page needs, such as ${clip(hidden[0], 100)}.` : "Google may load the files this page needs.", "Allow your CSS and JavaScript, or Google sees a broken page.") : undefined,
  ];
}

/* ---------- the pages we opened ---------- */

export type PageAudit = { url: string; title: string; description: string; h1: number; words: number; listed: boolean; /** Text of the first H1. */ heading: string; types: string[]; schema: string; /** False when the page was longer than we read: what we didn't see may still be there. */ whole: boolean; image?: string; published?: string; modified?: string; author?: string };
export type Crawl = {
  pages: PageAudit[];
  /** Pages we found in all, opened or not. */
  found: number;
  /** Linked or listed pages with a problem. `from` = a page that links to it. */
  problems: { url: string; kind: "broken" | "redirect" | "noindex" | "canonical"; note: string; from?: string }[];
};

/** Titles or descriptions used by more than one page. */
function repeated(pages: PageAudit[], key: "title" | "description") {
  const by = new Map<string, string[]>();
  for (const p of pages) if (p[key]) by.set(p[key], [...(by.get(p[key]) ?? []), p.url]);
  return [...by].filter(([, urls]) => urls.length > 1);
}

export function pageItems({ pages, found, problems }: Crawl): Item[] {
  const listed = pages.filter((p) => p.listed);
  const of = (kind: Crawl["problems"][number]["kind"]) => problems.filter((p) => p.kind === kind);
  const broken = of("broken");
  const moved = of("redirect").filter((p) => p.from);
  const hidden = of("noindex");
  const titles = repeated(listed, "title");
  const texts = repeated(listed, "description");
  const untitled = listed.filter((p) => !p.title).map((p) => path(p.url));
  const bareText = listed.filter((p) => !p.description).map((p) => path(p.url));
  const noH1 = listed.filter((p) => !p.h1 && p.whole).map((p) => path(p.url));
  const empty = listed.filter((p) => p.words < 50 && p.whole).map((p) => path(p.url));
  const n = listed.length;
  const links = [
    item("pagesBroken", "Working links", broken.length ? "fail" : "pass", broken.length ? broken.slice(0, 5).map((p) => `${path(p.url)} (${p.note}${p.from ? `, linked from ${path(p.from)}` : ", listed in your sitemap"})`).join("; ") + (broken.length > 5 ? ` and ${broken.length - 5} more` : "") + "." : `No broken page among the ${pages.length} we opened${found > pages.length ? ` of ${found} we found` : ""}.`, "Correct the link, or redirect the old address to the right page."),
    item("pagesMoved", "Links go straight there", moved.length ? "warn" : "pass", moved.length ? `${some(moved.map((p) => `${path(p.url)} from ${path(p.from!)}`), 4)} take a redirect first.` : "No link inside your site takes a detour.", "Link to the final address."),
  ];
  if (n <= 1 && !untitled.length) return [...links, item("pagesOnly", "Compared with your other pages", "pass", "We found no other page on this address, so there is nothing to compare.")];
  return [
    ...links,
    item("pagesTitles", "Every page has its own title", untitled.length ? "fail" : titles.length ? "warn" : "pass", untitled.length ? `No title on ${some(untitled)}.` : titles.length ? titles.slice(0, 3).map(([t, urls]) => `“${clip(t, 60)}” is on ${some(urls.map(path), 4)}`).join("; ") + "." : `${count(n, "different title")}.`, "Give each page a title that says what is only on that page."),
    item("pagesDescriptions", "Every page has its own description", bareText.length || texts.length ? "warn" : "pass", bareText.length ? `None on ${some(bareText)}.` : texts.length ? texts.slice(0, 3).map(([, urls]) => `The same one is on ${some(urls.map(path), 4)}`).join("; ") + "." : "All different.", "Write one or two sentences for each page."),
    item("pagesH1", "Main heading on every page", noH1.length ? "warn" : "pass", noH1.length ? `No H1 on ${some(noH1)}.` : "Every page we opened has one.", "Add one H1 that names the page's topic."),
    item("pagesText", "Text without JavaScript", empty.length ? "warn" : "pass", empty.length ? `Under 50 words in the HTML of ${some(empty)}.` : "Every page we opened sends its text in the HTML.", "Render the text on the server. Google may read it late, and many AI crawlers never do."),
    // A choice more often than a mistake, so it costs no points here.
    hidden.length ? item("pagesHidden", "Hidden on purpose?", "pass", `${some(hidden.map((p) => path(p.url)))} ${hidden.length === 1 ? "asks" : "ask"} not to be listed (noindex). Make sure you want that.`) : undefined,
  ];
}

/* ---------- sitemap ---------- */

export function sitemapItems(xml: string, base: URL, crawl: Crawl | undefined, now: number): Item[] {
  const urls = sitemapUrls(xml);
  if (!urls?.length) return [];
  const seen = new Set<string>();
  const twice = urls.filter((u) => seen.has(u) || !seen.add(u));
  // Only http or a www mix-up is surely wrong. Another domain or subdomain may be a language or section of the same company.
  const other = urls.filter((u) => new URL(u).origin !== base.origin && bare(new URL(u).host) === bare(base.host));
  const keys = new Set(urls.map(pageKey));
  const wrong = crawl?.problems.filter((p) => keys.has(pageKey(p.url))) ?? [];
  const dates = [...xml.matchAll(/<lastmod>\s*([^<\s]{1,40})\s*<\/lastmod>/gi)].map((m) => m[1]);
  const badDates = dates.filter((d) => !/^\d{4}(-\d{2}(-\d{2})?)?/.test(d) || Number.isNaN(Date.parse(d)) || Date.parse(d) > now + 2 * 86_400_000);
  const same = dates.length > 5 && new Set(dates.map((d) => d.slice(0, 10))).size === 1;
  return [
    item("sitemapHost", "Right address", other.length ? "fail" : "pass", other.length ? `${other.length} of ${urls.length} use another address, such as ${clip(new URL(other[0]).origin)} instead of ${base.origin}.` : "The same https and www as the page you entered.", "List only the final address: same https, same www or no www."),
    twice.length ? item("sitemapTwice", "No repeats", "warn", `${some([...new Set(twice)].map(path))} ${twice.length === 1 ? "is" : "are"} listed more than once.`, "List each page once.") : undefined,
    crawl ? item("sitemapWrong", "Only pages Google may list", wrong.some((p) => p.kind !== "canonical") ? "fail" : wrong.length ? "warn" : "pass", wrong.length ? `${wrong.slice(0, 5).map((p) => `${path(p.url)}: ${p.note}`).join("; ")}.` : "No problem among the pages we opened.", "Take these addresses out, or fix the pages. If your website builder makes this file by itself, you can leave a page that only names another one.") : undefined,
    badDates.length ? item("sitemapDates", "Dates", "warn", `${count(badDates.length, "date is", "dates are")} invalid or in the future, such as ${clip(badDates[0], 30)}.`, "Use the day the page really changed, like 2026-01-31.")
      : same ? item("sitemapDates", "Dates", "pass", `All ${dates.length} pages show ${dates[0].slice(0, 10)}. Google uses these dates only if they match real changes.`)
      : dates.length ? item("sitemapDates", "Dates", "pass", "The dates are valid.") : undefined,
  ];
}

/* ---------- title and description ---------- */

export function titleItems(title: string, names: string[], url: string, crawl: Crawl | undefined): Item[] {
  if (!title) return [];
  const width = titleWidth(title);
  const low = title.toLowerCase();
  const named = hasName(title, names);
  const words = low.match(/[\p{L}\p{N}]{4,}/gu) ?? [];
  const again = [...new Set(words.filter((w) => words.filter((x) => x === w).length > 2))];
  const twin = crawl?.pages.filter((p) => p.listed && p.title === title && pageKey(p.url) !== pageKey(url)).map((p) => path(p.url)) ?? [];
  return [
    item("titleWidth", "Fits in search results", fitsWidth(title) ? "pass" : "warn", width > MAX_TITLE_PX && fitsWidth(title) ? `About ${width} pixels. Google shows about ${MAX_TITLE_PX} on a computer, so the last letters may be cut.` : `About ${width} of ${MAX_TITLE_PX} pixels on a computer.`, "Put the important words first and shorten the rest."),
    item("titleName", "Your name in it", named ? "pass" : "warn", named ? "People can see whose page it is." : `“${names[0]}” isn't in the title.`, "End the title with your brand name."),
    again.length ? item("titleRepeat", "No stuffing", "warn", `“${again[0]}” appears three times or more.`, "Use each word once. Google may rewrite titles that repeat themselves.") : undefined,
    allCaps(title) ? item("titleCaps", "Normal capitals", "warn", "The whole title is in capitals.", "Use normal capitals. They are easier to read and Google may change them.") : undefined,
    crawl ? item("titleOwn", "Only on this page", twin.length ? "warn" : "pass", twin.length ? `Also used on ${some(twin)}.` : "No other page we opened uses it.", "Give each page its own title.") : undefined,
  ];
}

export function descriptionItems(description: string, title: string, url: string, crawl: Crawl | undefined): Item[] {
  if (!description) return [];
  const twin = crawl?.pages.filter((p) => p.listed && p.description === description && pageKey(p.url) !== pageKey(url)).map((p) => path(p.url)) ?? [];
  return [
    description === title ? item("descriptionSame", "Says more than the title", "warn", "It repeats the title.", "Use it to add what the title leaves out: who it is for and what they get.") : undefined,
    crawl ? item("descriptionOwn", "Only on this page", twin.length ? "warn" : "pass", twin.length ? `Also used on ${some(twin)}.` : "No other page we opened uses it.", "Write a separate one for each page.") : undefined,
  ];
}

/* ---------- share tags ---------- */

export function tagItems(meta: Map<string, string>, canonical: URL | undefined, url: URL): Item[] {
  const image = meta.get("og:image");
  const own = meta.get("og:url");
  const ownUrl = own && URL.canParse(own) ? new URL(own) : undefined;
  const main = (canonical ?? url).toString();
  return [
    image ? item("ogImageFull", "Full image address", /^https?:\/\//i.test(image) ? "pass" : "fail", /^https?:\/\//i.test(image) ? "Every app can load it." : "The address is relative, and several apps ignore it.", "Start it with https:// and your domain.") : undefined,
    own ? item("ogUrl", "One main address", ownUrl && pageKey(ownUrl.toString()) === pageKey(main) ? "pass" : "warn", ownUrl && pageKey(ownUrl.toString()) === pageKey(main) ? "og:url and the canonical link agree." : `og:url says ${clip(own)}, the canonical link says ${clip(main)}.`, "Use the same address in both.") : undefined,
    image ? item("ogImageAlt", "Image described", meta.has("og:image:alt") || meta.has("twitter:image:alt") ? "pass" : "warn", meta.has("og:image:alt") || meta.has("twitter:image:alt") ? "The share image has alt text." : "No og:image:alt.", "Add og:image:alt for people who can't see the picture.") : undefined,
  ];
}

/* ---------- can Google list it ---------- */

/** What happened when we asked for a variant of the address. Undefined = we couldn't tell. */
export type Probe = { status: number; url: string } | "none" | undefined;
export type IndexInput = { url: URL; canonicals: string[]; http: Probe; twin: { host: string; probe: Probe } | undefined; lost: Probe; hreflang: Attrs[] };

export function indexItems({ url, canonicals, http, twin, lost, hreflang }: IndexInput): Item[] {
  const names = [...new Set(canonicals)];
  const codes = hreflang.map((l) => (l.hreflang ?? "").trim());
  const badCodes = codes.filter((c) => !/^(x-default|[a-z]{2,3}(-[a-z]{4})?(-[a-z]{2})?)$/i.test(c));
  const self = hreflang.some((l) => URL.canParse(l.href ?? "", url) && pageKey(new URL(l.href, url).toString()) === pageKey(url.toString()));
  const landed = (p: Probe) => (typeof p === "object" ? new URL(p.url) : undefined);
  const secure = landed(http)?.protocol === "https:";
  const twinAt = landed(twin?.probe);
  return [
    names.length > 1 ? item("canonicalOnce", "One canonical link", "fail", `The page names ${names.length} main addresses: ${some(names.map((n) => clip(n)), 3)}.`, "Keep one. With several, Google ignores them all.") : undefined,
    // The page says "my address is A" while A sends everyone to B: Google gets two answers.
    twin && twinAt?.host === url.host && names.length === 1 && new URL(names[0]).host === twin.host ? item("canonicalHost", "Canonical link opens directly", "warn", `It names ${twin.host}, but that address redirects to ${url.host}.`, `Use ${url.host} in the canonical link, og:url, schema and sitemap, or turn the redirect around.`) : undefined,
    http === "none" ? item("httpRedirect", "Old http:// links", "pass", "http:// is switched off, so only the secure address works.") : http ? item("httpRedirect", "Old http:// links", secure ? "pass" : "fail", secure ? "http:// sends visitors to https://." : "http:// opens without going to https://, so two versions exist.", "Redirect every http:// address to https:// with a 301.") : undefined,
    twin && twin.probe === "none" ? item("wwwTwin", "With and without www", "warn", `${twin.host} doesn't open, so people who type it see an error.`, `Point ${twin.host} at your site and redirect it to ${url.host}.`)
      : twin && twinAt ? item("wwwTwin", "With and without www", twinAt.host === url.host || names.length === 1 ? "pass" : "warn", twinAt.host === url.host ? `${twin.host} leads to ${url.host}.` : names.length === 1 ? `Both open, but your canonical link names ${new URL(names[0]).host}, so Google counts one. A redirect is cleaner.` : `${twin.host} and ${url.host} both open as separate sites.`, `Redirect ${twin.host} to ${url.host} with a 301.`) : undefined,
    typeof lost === "object" && lost.status < 500 && lost.status !== 403 && lost.status !== 429
      ? item("lostPage", "Missing pages say so", lost.status === 404 || lost.status === 410 ? "pass" : "warn", lost.status === 404 || lost.status === 410 ? "An address that doesn't exist answers 404." : `An address that doesn't exist answers ${lost.status} as if it were a page.`, "Answer with status 404, so Google doesn't list empty pages.") : undefined,
    hreflang.length ? item("hreflang", "Other languages", badCodes.length || !self ? "warn" : "pass", badCodes.length ? `Not a valid code: ${some(badCodes.map((c) => `“${clip(c, 20)}”`))}.` : !self ? "The language list leaves out this page itself." : `${codes.length} versions, all with valid codes.`, "List every version, this page included, with codes such as en or en-IN.") : undefined,
  ];
}

/* ---------- content ---------- */

const VAGUE = /^(click here|here|read more|learn more|more|this|link|see more|find out more|details)$/i;

/** The file name in an address. Some hosts add settings behind it: …/logo.png/:/rs=w:300. */
const pictureName = (src: string) => (src.startsWith("data:") ? "" : src.replace(/^(https?:)?\/\/[^/]*/i, "").split(/[?#]/)[0].replace(/%20|%5B|%5D/gi, " ").split("/").reverse().find((p) => /\.[a-z]{3,4}$/i.test(p))) || "an image without a file name";

export function contentItems(home: PageText, images: Attrs[], url: URL): Item[] {
  const blocks = mainBlocks(home);
  const heads = blocks.filter((b) => /^h[1-6]$/.test(b.tag));
  const skips: string[] = [];
  heads.forEach((h, i) => {
    const level = Number(h.tag[1]), before = i ? Number(heads[i - 1].tag[1]) : level;
    if (level > before + 1) skips.push(`${h.tag.toUpperCase()} “${clip(h.text, 40)}” follows ${heads[i - 1].tag.toUpperCase()}`);
  });
  const noAlt = images.filter((i) => i.alt === undefined).map((i) => clip(pictureName(i.src || i["data-src"] || ""), 50));
  const inside = new Set<string>();
  const vague: string[] = [];
  for (const l of home.links) {
    if (!URL.canParse(l.href, url)) continue;
    const u = new URL(l.href, url);
    if (/^https?:$/.test(u.protocol) && sameSite(u.host, url.host) && pageKey(u.toString()) !== pageKey(url.toString())) inside.add(pageKey(u.toString()));
    // Phone and mail links, and menu buttons that open on this page, need no description of a page.
    if (/^https?:$/.test(u.protocol) && pageKey(u.toString()) !== pageKey(url.toString()) && VAGUE.test(l.text.trim())) vague.push(`“${l.text.trim()}” to ${path(u.toString())}`);
  }
  return [
    item("headings", "Section headings", heads.filter((h) => h.tag === "h2").length ? (skips.length ? "warn" : "pass") : "warn", !heads.some((h) => h.tag === "h2") ? "No H2 headings, so the page reads as one block." : skips.length ? `Levels are skipped: ${some(skips, 3)}.` : `${count(heads.length, "heading")} in a clean order.`, "Use H2 for each section and H3 inside it, without jumping a level."),
    noAlt.length ? item("altNames", "Images without a description", "warn", `${some([...new Set(noAlt)])}.`, "Say what each one shows in its alt text, or use alt=\"\" for decoration.") : undefined,
    item("insideLinks", "Links to your other pages", inside.size >= 3 ? "pass" : "warn", inside.size ? `${count(inside.size, "page")} linked from here.` : "This page links to none of your other pages.", "Link to your main pages with normal links, so Google can find them."),
    vague.length ? item("linkText", "Link words", "warn", `${some(vague, 4)}.`, "Say where the link goes: “See pricing” instead of “Click here”.") : undefined,
  ];
}

/** The headings as an indented list. */
export const outline = (home: PageText) => mainBlocks(home).filter((b) => /^h[1-6]$/.test(b.tag)).slice(0, 200).map((b) => `${"  ".repeat(Number(b.tag[1]) - 1)}${b.tag.toUpperCase()}  ${clip(b.text, 160)}`).join("\n");

/* ---------- speed and mobile ---------- */

export type SpeedInput = { url: URL; headers: Record<string, string | string[] | undefined>; bytes: number; /** False when the page was longer than we read. */ whole: boolean; viewport: string; images: Attrs[]; scripts: Attrs[]; styles: Attrs[]; iframes: Attrs[] };

export function speedItems({ url, headers, bytes, whole, viewport, images, scripts, styles, iframes }: SpeedInput): Item[] {
  const encoding = String(headers["content-encoding"] ?? "").trim();
  const kb = Math.round(bytes / 1024);
  const insecure = url.protocol === "https:" ? [...images, ...scripts, ...iframes].map((t) => t.src ?? "").concat(styles.map((s) => s.href ?? "")).filter((s) => /^http:\/\//i.test(s)) : [];
  // Sized by CSS or by a framework is fine too, so only plain images count, and only as a hint.
  const unsized = images.filter((i) => !(i.width && i.height) && !/aspect-ratio|height\s*:/i.test(i.style ?? "") && i.src && !i.src.startsWith("data:"));
  const zoomOff = /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0*)?\s*(,|$)/i.test(viewport);
  const outside = new Set(scripts.map((s) => s.src).filter(Boolean)).size;
  return [
    bytes > 2048 ? item("compressed", "Compressed", encoding ? "pass" : "warn", encoding ? `Sent with ${clip(encoding, 20)}.` : "The page is sent without compression.", "Turn on Brotli or gzip on your server or CDN.") : undefined,
    item("htmlSize", "Page size", kb <= 300 ? "pass" : "warn", !whole ? "Over 2 MB of HTML. Google reads only the first 2 MB of a page." : `${kb} KB of HTML, before images and scripts.`, "Move large data and inline images out of the HTML."),
    item("scripts", "Scripts", outside <= 30 ? "pass" : "warn", `${count(outside, "script file")} in the HTML.`, "Remove chat, tracking and widget scripts you don't need."),
    insecure.length ? item("insecure", "Insecure files", "fail", `${count(insecure.length, "file loads", "files load")} over http://, such as ${clip(insecure[0], 100)}. Browsers block or warn about them.`, "Load everything over https://.") : undefined,
    unsized.length ? item("imageSizes", "Images keep their place", "warn", `${unsized.length} of ${images.length} images have no width and height in the HTML, so the page may jump while loading.`, "Add width and height, or reserve the space with CSS.") : undefined,
    viewport ? item("zoom", "Zoom on phones", zoomOff ? "warn" : "pass", zoomOff ? "The viewport tag stops people from zooming in." : "People can zoom in.", "Remove user-scalable=no and maximum-scale=1.") : undefined,
  ];
}

export const speedFacts = ({ url, headers, bytes }: SpeedInput, status: number, ms: number) =>
  [`address: ${url}`, `status: ${status}`, `answer time: ${ms} ms (from our server)`, `html: ${Math.round(bytes / 1024)} KB`, ...["server", "content-type", "content-encoding", "cache-control", "strict-transport-security", "x-robots-tag"].flatMap((h) => (headers[h] ? [`${h}: ${clip(String(headers[h]), 200)}`] : []))].join("\n");

/** Kit checks that read English wording: skipped for pages in other languages. */
export const WORDING = ["definition", "who", "price", "does", "start", "compare", "proof"] as const;
export const kitWording = (kit: KitReport) => (kit.english ? kit.items.filter((i) => (WORDING as readonly string[]).includes(i.id)) : []);
