import type { AiFilesReport, CheckItem, KitReport, PageSchema, SeoCard, SeoReport, SiteReport, SitemapReport } from "./checks";
import { scoreOf } from "./checks";
import { sitemapLine } from "./ai-files";
import { AI_SEARCH_BOTS, buildRobotsTxt } from "./generators";
import { kitFiles } from "./pack";
import { parseRobots, robotsVerdict } from "./robots";
import { kitWording } from "./seo-audit";
import { SEO_CARDS, type SeoCardId } from "./seo-cards";
import { addToSitemap, buildSitemap } from "./sitemap";

/** The SEO dashboard: one card per file or page part, with what is there now and a better version. Pure. */

/** Null = not there. Undefined = we couldn't read it, so we neither call it missing nor offer to replace it. */
type RootFile = string | null | undefined;
export type BoardInput = {
  kit: KitReport;
  site?: SiteReport;
  aifiles?: AiFilesReport;
  sitemap?: SitemapReport;
  files: { robots: RootFile; llms: RootFile; llmsFull: RootFile; sitemap: RootFile; facts: RootFile };
  path: string;
  title: string;
  description: string;
  /** The page's other tags and its JSON-LD, as text. */
  head: string;
  schema: string;
  /** The detailed checks, per card. */
  extra: Partial<Record<SeoCardId, (CheckItem | undefined)[]>>;
  /** What the cards without a file show as the present state. */
  now: Record<"index" | "pages" | "speed" | "content", string>;
  /** schema.org data written into the HTML tags: then the schema isn't missing. */
  microdata: boolean;
  schemaPages: PageSchema[];
  schemaPagesItem?: CheckItem;
};

const MAX_SHOWN = 20_000;
/** Root files are read up to 64 KB: a longer one is only partly here, so an "improved" copy would lose the rest. */
const MAX_READ = 64 * 1024;
const whole = (text: string) => new TextEncoder().encode(text).length < MAX_READ;

/**
 * The site's own robots.txt with only what is missing added at the end. AI search bots that are shut out get a
 * group of their own, which replaces the general one for them, so its closed paths are repeated there.
 * Undefined when there is nothing to add, or when the additions wouldn't open the page.
 */
export function improveRobots(text: string, path: string, sitemapUrl?: string): string | undefined {
  const groups = parseRobots(text);
  const shutOut = (g: typeof groups) => AI_SEARCH_BOTS.filter((b) => !robotsVerdict(g, b, path).allowed);
  const blocked = shutOut(groups);
  const closed = groups.filter((g) => g.agents.includes("*")).flatMap((g) => g.rules).filter((r) => !r.allow && r.pattern && !/^\/?\*?$/.test(r.pattern)).map((r) => r.pattern);
  const parts = [
    blocked.length > 0 && ["# AI search and assistants: allowed", ...blocked.map((b) => `User-agent: ${b}`), "Allow: /", ...new Set(closed.map((p) => `Disallow: ${p}`))].join("\n"),
    !sitemapLine(text) && sitemapUrl && `Sitemap: ${sitemapUrl}`,
  ].filter(Boolean);
  if (!parts.length) return undefined;
  const next = `${text.trimEnd()}\n\n${parts.join("\n\n")}\n`;
  return shutOut(parseRobots(next)).length ? undefined : next;
}

/** The facts the page states, in its own words. What it doesn't say is left out, never guessed. */
const buildFacts = (k: KitReport) =>
  `${JSON.stringify({ name: k.name, url: k.url, description: k.description || undefined, what: k.what, audience: k.audience, price: k.price, features: k.features.length ? k.features : undefined, logo: k.logo, email: k.email, profiles: Object.values(k.socials).length ? Object.values(k.socials) : undefined }, null, 2)}\n`;

function isJson(text: string | null): boolean {
  try {
    return text !== null && typeof JSON.parse(text) === "object";
  } catch {
    return false;
  }
}

const about = (id: SeoCardId) => SEO_CARDS.find((c) => c.id === id)!;

type Draft = Omit<SeoCard, "status" | "score" | "ready" | "items" | "current" | "added" | "passed" | "total"> & { items: (CheckItem | undefined)[]; current: RootFile; missing: boolean; /** `made` is the current file with lines added. */ extends?: boolean };

/** Where `made` differs from the file it was built on. */
export function addedLines(before: string, after: string): number[] {
  const lines = before.split("\n").map((l) => l.trim());
  const old = new Set(lines);
  // startsWith: a sitemap written on one line loses only its closing tag, which moves to the end.
  return after.split("\n").flatMap((l, i) => (l.trim() && !old.has(l.trim()) && !lines[i]?.startsWith(l.trim()) ? [i] : []));
}

const ORDER = { fail: 0, warn: 1, pass: 2 };

function finish({ items: found, current, missing, made, questions, extends: adds, ...rest }: Draft): SeoCard {
  const items = found.filter((i) => !!i).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const unread = (rest.kind === "file" && current === undefined) || !items.length;
  const good = items.every((i) => i.status === "pass");
  return {
    ...rest,
    items,
    passed: items.filter((i) => i.status === "pass").length,
    total: items.length,
    status: unread ? "unread" : missing ? "missing" : good ? "good" : "improve",
    score: unread ? undefined : missing ? 0 : scoreOf(items),
    current: current ? current.slice(0, MAX_SHOWN) + (current.length > MAX_SHOWN ? "\n…" : "") : undefined,
    made: unread || good ? undefined : made || undefined,
    added: !unread && !good && adds && current && made ? addedLines(current, made) : undefined,
    questions: unread || good ? undefined : questions,
    ready: !unread && !good && !!(made || questions?.length || rest.pages?.some((p) => p.made)),
  };
}

export function seoBoard({ kit, site, aifiles, sitemap, files, path, title, description, head, schema, extra, now, microdata, schemaPages, schemaPagesItem }: BoardInput): SeoReport {
  const line = (text: string) => text.replace(/\s+/g, " ").trim(); // one tag per line, so they can be told apart
  const made = kitFiles(kit, { title: line(kit.title), description: line(kit.description), faq: kit.faq, software: true });
  const tags = made.tags.split("\n");
  const tag = (start: string) => tags.find((l) => l.startsWith(start));
  const origin = new URL(kit.url).origin;
  const of = (report: { items: CheckItem[] } | undefined, ...ids: string[]) => ids.map((id) => report?.items.find((i) => i.id === id));
  const own = (id: string, label: string, ok: boolean, detail: string, fix: string): CheckItem => ({ group: "", id, label, status: ok ? "pass" : "warn", detail, fix: ok ? undefined : fix });

  // New tags can't make a picture bigger: when only that is wrong, don't offer tags as the answer.
  const tagsWrong = !site || [...of(site, "canonical", "ogText", "ogImage", "card"), ...(extra.tags ?? []).filter((i) => i?.id !== "ogImageAlt")].some((i) => i && i.status !== "pass");
  const { robots, llms, llmsFull, facts, sitemap: xml } = files;
  const sitemapUrl = sitemapLine(robots) ?? `${origin}/sitemap.xml`;
  const lacking = new Set(sitemap?.existing?.missing);
  // Only pages we opened: a link we merely saw may be broken.
  const toAdd = sitemap?.pages.filter((p) => p.opened && lacking.has(p.url)).map((p) => p.url) ?? [];

  const schemaItems = extra.schema ?? of(kit, "schema");
  const cards = [
    finish({
      ...about("index"), where: "In your hosting settings and the <head> of this page.",
      current: now.index, missing: false, items: [...of(site, "indexable", "https", "canonical"), ...of(kit, "listed").filter((i) => i?.status !== "pass"), ...(extra.index ?? []), ...of(site, "lang", "icon")],
    }),
    finish({ ...about("pages"), where: "On the pages named here.", current: now.pages, missing: false, items: extra.pages ?? [] }),
    finish({ ...about("speed"), where: "In your hosting settings and your page's code.", current: now.speed, missing: false, items: [...of(site, "speed", "viewport", "hsts"), ...(extra.speed ?? [])] }),
    finish({
      ...about("robots"), where: "Root of your site.",
      current: robots, missing: robots === null, extends: true,
      items: [...of(aifiles, "robots", "bots"), ...(extra.robots ?? []), typeof robots === "string" ? own("robotsSitemap", "Link to your sitemap", !!sitemapLine(robots), sitemapLine(robots) ? "Set." : "No Sitemap line.", "Add a line with the full address of your sitemap.") : undefined],
      made: robots === null ? buildRobotsTxt({ search: true, aiSearch: true, aiTraining: true, blockedPaths: "", sitemap: sitemapUrl }) : typeof robots === "string" && whole(robots) ? improveRobots(robots, path, xml === undefined ? undefined : sitemapUrl) : undefined,
    }),
    finish({
      ...about("sitemap"), where: "Root of your site. Then submit it in Google Search Console.",
      current: xml, missing: xml === null, extends: true,
      items: [...(site ? of(site, "sitemap") : of(aifiles, "sitemap")), typeof xml === "string" && sitemap?.existing?.missing ? own("sitemapComplete", "All pages listed", !toAdd.length, toAdd.length ? `${toAdd.length} ${toAdd.length === 1 ? "page we opened isn't" : "pages we opened aren't"} in it: ${toAdd.slice(0, 5).map((u) => new URL(u).pathname).join(", ")}${toAdd.length > 5 ? " and more" : ""}.` : "Every page we opened is in it.", "Add the pages you want in search results.") : undefined, ...(extra.sitemap ?? [])],
      made: xml === null ? (sitemap?.pages.length ? buildSitemap(sitemap.pages.map((p) => p.url)) : undefined) : typeof xml === "string" && toAdd.length && whole(xml) ? addToSitemap(xml, toAdd) : undefined,
    }),
    finish({
      ...about("llms"), optional: true, where: llms ? "Root of your site. Compare it with yours before you replace it." : "Root of your site.",
      current: llms, missing: llms === null, items: of(aifiles, "llms"), made: made.llms,
    }),
    finish({
      ...about("llmsFull"), optional: true, where: "Root of your site.",
      current: llmsFull, missing: llmsFull === null, items: of(aifiles, "llmsFull"), made: aifiles?.llmsFull,
    }),
    finish({
      ...about("facts"), optional: true, where: "Root of your site.",
      current: facts, missing: facts === null,
      items: [facts === undefined ? undefined : own("facts", "facts.json", isJson(facts), facts === null ? "Not found. It is optional: we know of no AI company that says it reads this file. Schema comes first." : isJson(facts) ? "Found, and it is valid JSON." : "Found, but it isn't valid JSON.", "Publish the file we made, or skip it.")],
      made: buildFacts(kit),
    }),
    finish({
      ...about("title"), where: "Inside the <head> of this page, in place of the old one.",
      current: title, missing: !title, items: [...of(site, "title"), ...(extra.title ?? [])], made: tag("<title>") === `<title>${title}</title>` ? undefined : tag("<title>"),
    }),
    finish({
      ...about("description"), where: "Inside the <head> of this page, in place of the old one.",
      current: description, missing: !description, items: [...of(site, "description"), ...(extra.description ?? [])], made: line(kit.description) === line(description) ? undefined : tag('<meta name="description"'),
    }),
    finish({
      ...about("content"), where: "In the text of this page.",
      current: now.content, missing: false, items: [...of(site, "h1", "alt"), ...of(kit, "text"), ...(extra.content ?? []), ...kitWording(kit), ...of(kit, "help")],
    }),
    finish({
      ...about("tags"), where: "Inside the <head> of this page, in place of the old ones.",
      current: head, missing: !head, items: [...of(site, "canonical", "ogText", "ogImage", "ogImageSize", "card"), ...(extra.tags ?? [])], made: tagsWrong ? tags.filter((l) => !/^<(title>|meta name="description")/.test(l)).join("\n") : undefined,
    }),
    finish({
      ...about("schema"), where: `Inside the <head>. ${schema ? "Compare it with yours first and keep what only yours has." : "Remove SoftwareApplication if you don't sell an app."}`,
      current: schema, missing: !schema && !microdata, items: [...schemaItems, schemaPagesItem], made: schemaItems.some((i) => i && i.status !== "pass") ? made.schema : undefined, pages: schemaPages,
    }),
    finish({
      ...about("faq"), where: "In your page's text, with its schema.",
      current: undefined, missing: false, items: of(kit, "faq"), questions: kit.faq,
    }),
  ];
  // A file nobody has to publish costs no points when it isn't there.
  const scores = cards.flatMap((c) => (c.score === undefined || (c.optional && c.status === "missing") ? [] : [c.score]));
  return { url: kit.url, checked: kit.checked, host: kit.host, score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0, cards };
}
