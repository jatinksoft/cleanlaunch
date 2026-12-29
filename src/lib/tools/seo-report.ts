import { scoreOf, weightOf, type CheckItem, type Level, type SeoCard, type SeoPreview, type SeoReport } from "./checks";

/** Sorts the checks of all cards into one report, the way people read it: by topic, each with a reason. Pure. */

export const SECTIONS = [
  { id: "search", name: "Search and indexing", icon: "searchResult", about: "Can Google find, read and list your pages?" },
  { id: "page", name: "On-page SEO", icon: "textCheck", about: "Title, description, headings, links and images." },
  { id: "speed", name: "Page weight and server", icon: "gauge", about: "What the page loads and how fast your server answers." },
  { id: "safe", name: "Mobile and security", icon: "shield", about: "Does it work on phones, and is it safe to visit?" },
  { id: "share", name: "Sharing and schema", icon: "linkCard", about: "How links to you look, and facts that machines can read." },
  { id: "ai", name: "AI search", icon: "robot", about: "Can ChatGPT, Claude and others read and quote you?" },
] as const;
export const AI_SECTIONS = [
  { id: "access", name: "Can AI open it", icon: "globe", about: "Crawlers, search listing, and text they can read." },
  { id: "clear", name: "Does AI understand it", icon: "robot", about: "What you are, in words a machine can't misread." },
  { id: "answers", name: "Answers for buyers", icon: "message", about: "What people ask an assistant before they buy." },
  { id: "trust", name: "Reasons to trust you", icon: "shield", about: "Assistants look for proof before they recommend." },
  { id: "schema", name: "Facts for machines", icon: "code", about: "Structured data that says who you are." },
  { id: "files", name: "Files for AI", icon: "fileSpark", about: "Optional guides that some AI tools read." },
] as const;
type SeoSection = (typeof SECTIONS)[number]["id"];
type AiSection = (typeof AI_SECTIONS)[number]["id"];

/** Only what matters to an assistant. A check that isn't here belongs to the SEO report alone. */
const AI_CHECKS: Record<AiSection, string[]> = {
  access: ["bots", "indexable", "listed", "robotsGoogle", "text", "pagesText", "pagesHidden", "robots", "robotsLines", "https", "canonical", "canonicalHost", "canonicalOnce", "speed", "pagesBroken", "sitemap", "sitemapWrong", "sitemapHost", "sitemapComplete"],
  clear: ["definition", "title", "titleName", "description", "h1", "headings", "reading", "lang", "pagesTitles", "pagesDescriptions", "pagesH1", "altNames"],
  answers: ["who", "does", "price", "start", "compare", "faq"],
  trust: ["proof", "help", "aboutPage", "profiles", "schemaSocial", "schemaRating"],
  schema: ["schema", "schemaValid", "schemaContext", "schemaNeeded", "schemaUseful", "schemaLinks", "schemaSample", "schemaName", "schemaPages"],
  files: ["llms", "llmsFull", "facts"],
};
const AI_PLACE = Object.fromEntries(Object.entries(AI_CHECKS).flatMap(([section, ids]) => ids.map((id) => [id, section]))) as Record<string, AiSection>;
/** The files and blocks the AI report offers a better version of. */
export const AI_CARDS = ["robots", "sitemap", "llms", "llmsFull", "facts", "schema", "faq"];

const BY_CARD: Record<string, SeoSection> = { index: "search", pages: "search", robots: "search", sitemap: "search", title: "page", description: "page", content: "page", speed: "speed", tags: "share", schema: "share", llms: "ai", llmsFull: "ai", facts: "ai", faq: "ai" };
const BY_CHECK: Record<string, SeoSection> = {
  https: "safe", httpRedirect: "safe", hsts: "safe", insecure: "safe", serverHeader: "safe", protection: "safe", viewport: "safe", zoom: "safe", doctype: "safe", charset: "safe", lang: "page", urlFriendly: "page",
  bots: "ai", definition: "ai", who: "ai", price: "ai", does: "ai", start: "ai", compare: "ai", proof: "ai", help: "ai",
};

/** A clear name where the card's own title is missing, and why the check matters. */
const TEXT: Record<string, [name: string | undefined, why: string]> = {
  indexable: [undefined, "A page that asks not to be listed never shows up in Google, however good it is."],
  canonical: [undefined, "It tells Google which address is the main one when a page opens at several."],
  canonicalHost: [undefined, "When the main address redirects somewhere else, Google gets two different answers and picks one itself."],
  canonicalOnce: [undefined, "With two main addresses, Google ignores both."],
  wwwTwin: ["With and without www", "People and links use both. They should end up in one place."],
  lostPage: ["Missing pages (404)", "If a missing page looks like a real one, Google fills its list with empty pages."],
  hreflang: ["Language versions", "They help Google show each visitor the right language."],
  icon: ["Site icon (favicon)", "It is shown in tabs, bookmarks and next to your name in Google."],
  metaRefresh: [undefined, "It surprises visitors, and Google prefers a real redirect."],
  pagesBroken: ["Broken links on your site", "They end the visit, and Google stops at a dead end."],
  pagesMoved: ["Links that redirect", "Each detour costs time. A direct link is faster for people and Google."],
  pagesTitles: ["Titles of your other pages", "Pages with the same title compete with each other in search."],
  pagesDescriptions: ["Descriptions of your other pages", "Without one, Google picks a piece of text itself."],
  pagesH1: ["H1 on your other pages", "It tells people and Google what the page is about."],
  pagesText: ["Text on your other pages", "Text that only appears with JavaScript may be read late or never."],
  pagesHidden: ["Pages hidden from Google", "Useful for thank-you pages, costly when it happens by mistake."],
  robots: ["robots.txt", "The first file crawlers open. It says what they may read."],
  robotsGoogle: ["Google and Bing allowed", "A blocked page can't be read, so it hardly ever ranks."],
  robotsLines: ["robots.txt has no mistakes", "Crawlers skip lines they don't understand."],
  robotsAssets: ["Google can load styles and scripts", "Google looks at the finished page. Without these files it sees a broken one."],
  robotsSitemap: ["Sitemap named in robots.txt", "It is how every search engine finds your sitemap by itself."],
  sitemap: ["XML sitemap", "It lists your pages, so new ones are found sooner."],
  sitemapComplete: ["Sitemap lists all pages", "A page that is missing may be found late."],
  sitemapHost: ["Sitemap uses the right address", "Addresses that redirect waste Google's visit."],
  sitemapWrong: ["Sitemap has only working pages", "Broken or hidden pages in it make Google trust the file less."],
  sitemapDates: ["Sitemap dates", "Google uses them to decide what to read again, but only when they are true."],
  sitemapTwice: ["Sitemap has no repeats", "Each page needs one line."],
  title: ["Title tag", "The headline of your page in Google and the first thing people read."],
  titleWidth: ["Title fits in Google", "Google measures width, not letters. The end of a long title is cut off."],
  titleName: ["Your name in the title", "People click names they know."],
  titleOwn: ["Title used on one page only", "Google has to choose between pages with the same title."],
  titleRepeat: ["Title without repeated words", "Google may rewrite titles that repeat themselves."],
  titleCaps: ["Title in normal letters", "All capitals are hard to read, and Google may change them."],
  description: ["Meta description", "Your advert under the title. It doesn't change your rank, but it decides who clicks."],
  descriptionOwn: ["Description used on one page only", "The same text everywhere tells people nothing about this page."],
  descriptionSame: ["Description adds to the title", "Repeating the title wastes the space."],
  h1: ["Main heading (H1)", "It names the topic of the page for people, Google and screen readers."],
  headings: ["Headings", "They split the page into parts that people can skim and Google can understand."],
  keywords: ["Words you use most", "Your title and text should be about the same thing."],
  reading: [undefined, "People leave when a text is hard work."],
  alt: ["Image descriptions (alt text)", "Google and screen readers can't see pictures. They read this text."],
  altNames: ["Images without alt text", "Each one is a picture Google knows nothing about."],
  insideLinks: ["Links on this page", "Google finds your other pages through them, and visitors stay longer."],
  linkText: ["Link words", "“See pricing” tells people and Google more than “Click here”."],
  text: ["Text in the HTML", "Google and AI read the HTML first. Little text means little to rank."],
  lang: ["Page language", "It helps Google, translation tools and screen readers."],
  urlFriendly: [undefined, "A readable address is easier to trust, share and remember."],
  speed: ["Server response time", "Everything else waits for it. Slow pages lose visitors."],
  compressed: ["Text compression", "Compressed pages are much smaller and load faster."],
  htmlSize: ["HTML page size", "A large page takes longer on phones."],
  scripts: ["Number of scripts", "Each one costs loading time and battery."],
  requests: [undefined, "Every file is one more thing to fetch."],
  blocking: [undefined, "Until they are loaded, visitors see a white page."],
  imageFormat: [undefined, "Images are often the heaviest part of a page."],
  domSize: [undefined, "A very large page is slow to draw and to scroll."],
  imageSizes: ["Images have a width and height", "Without them the page jumps while it loads."],
  https: ["HTTPS (secure connection)", "Browsers warn people about sites without it, and Google prefers sites with it."],
  httpRedirect: ["Old http:// links lead to https://", "Otherwise two versions of your site exist, one of them unsafe."],
  hsts: ["HTTPS always (HSTS)", "Browsers then never try the unsafe version."],
  insecure: ["No unsafe files on the page", "Browsers block them, so parts of your page may be missing."],
  serverHeader: [undefined, "It is a hint for attackers and of no use to visitors."],
  protection: [undefined, "They stop others from framing your page or tricking the browser."],
  viewport: ["Mobile layout (viewport)", "Google judges your site by its phone version."],
  zoom: ["Zoom on phones", "Some people can't read small text without it."],
  doctype: ["HTML5 doctype", "Without it browsers fall back to rules from the 1990s."],
  charset: [undefined, "It keeps accents, currency signs and emoji readable."],
  ogText: ["Share title and text (Open Graph)", "It is what people see when someone shares your link."],
  ogImage: ["Share image", "Links with a picture get noticed."],
  ogImageSize: ["Share image size", "A small or square picture is cropped or shown tiny."],
  ogImageFull: ["Share image address", "Several apps can't load a short address."],
  ogImageAlt: ["Share image described", "Screen readers read it aloud."],
  ogUrl: ["Share address", "Likes and shares are counted for this address."],
  card: ["X (Twitter) card", "Without it, X shows a plain link."],
  schema: ["Structured data (schema.org)", "It tells Google who you are in a format it can't misread."],
  schemaValid: ["Schema can be read", "One missing comma and Google skips the whole block."],
  schemaContext: ["Schema has its @context", "Without it, nobody knows which dictionary you use."],
  schemaNeeded: ["Schema has its required fields", "Google ignores a block that lacks them."],
  schemaUseful: ["Schema is complete", "More true facts give Google more to show."],
  schemaLinks: ["Links inside the schema", "Wrong addresses connect your facts to someone else's site."],
  schemaSample: ["No sample text in the schema", "Left-over text looks careless and confuses Google."],
  schemaName: ["Same name in schema and share tags", "Google shows the name it is sure about."],
  schemaSocial: ["Social profiles in the schema", "They tie your profiles to your brand."],
  schemaRating: ["Ratings are visible", "Google may punish ratings that visitors can't see."],
  schemaPages: ["Schema on your other pages", "Each page can describe its own content."],
  bots: ["AI search bots allowed", "A blocked assistant can't read or quote you."],
  llms: ["llms.txt", "Optional. A short guide to your site that some AI tools read."],
  llmsFull: ["llms-full.txt", "Optional. Your main pages as plain text."],
  facts: ["facts.json", "Optional. No AI company says it reads this file."],
  faq: ["Questions and answers on the page", "AI likes to quote a clear question with a short answer."],
  definition: ["One sentence that says what you are", "Assistants quote it when someone asks about you."],
  who: [undefined, "Assistants recommend products to people they are made for."],
  price: [undefined, "It is one of the first things buyers ask an assistant."],
  does: [undefined, "Clear features are easy to match with what someone needs."],
  start: [undefined, "It shows people that starting is simple."],
  compare: [undefined, "Buyers ask assistants to compare. Give them the answer."],
  proof: [undefined, "Assistants look for signs that others trust you."],
  help: [undefined, "A way to reach you is a sign of a real business."],
  aboutPage: [undefined, "It says who is behind the product, which assistants look for."],
  profiles: [undefined, "They show it is the same business everywhere."],
};
/** Why it matters to an assistant, where the reason above is about Google. */
const AI_WHY: Record<string, string> = {
  indexable: "Assistants that search the web mostly start from a search index. A hidden page isn't in it.",
  listed: "Assistants that search the web mostly start from a search index.",
  robotsGoogle: "Google's AI answers and Copilot use the same crawlers as their search.",
  text: "Many AI crawlers don't run JavaScript. What isn't in the HTML doesn't exist for them.",
  pagesText: "Many AI crawlers don't run JavaScript, so these pages look empty to them.",
  pagesHidden: "A hidden page can't be quoted.",
  https: "Assistants link to their sources, and people don't open unsafe ones.",
  canonical: "It says which address to quote.",
  canonicalHost: "Two different answers about your main address make it unclear which one to quote.",
  canonicalOnce: "With two main addresses it is unclear which one to quote.",
  speed: "An assistant that opens your page during a chat doesn't wait long.",
  pagesBroken: "A crawler stops at a dead end.",
  sitemap: "It helps crawlers find all your pages.",
  sitemapWrong: "Crawlers waste their visit on pages that don't work.",
  sitemapHost: "Crawlers waste their visit on addresses that redirect.",
  title: "The first thing a crawler reads, and often the name of the link to you.",
  titleName: "It ties the page to your name.",
  description: "A ready summary of the page.",
  h1: "It names the topic of the page.",
  headings: "They split the page into parts that can be quoted on their own.",
  reading: "Short, plain sentences are easier to quote.",
  lang: "It says in which language to quote you.",
  pagesTitles: "Pages with the same title are hard to tell apart.",
  pagesDescriptions: "Without one, a page has no ready summary.",
  pagesH1: "It tells what each page is about.",
  altNames: "A crawler that reads text sees nothing of a picture without it.",
  schema: "It says who you are in a format that can't be misread.",
  schemaValid: "One missing comma and the whole block is skipped.",
  schemaNeeded: "A block without them is often ignored.",
  schemaUseful: "More true facts leave less to guess.",
  schemaSample: "Left-over text gives machines wrong facts about you.",
  schemaName: "One name everywhere is easier to recognise.",
  schemaRating: "Claims that nobody can see on the page cost trust.",
};

export type ReportRow = { item: CheckItem; card: SeoCard; name: string; why?: string; level: Level; weight: number; /** This row shows the card's better version. */ better: boolean };
export type ReportSection = ((typeof SECTIONS)[number] | (typeof AI_SECTIONS)[number]) & { rows: ReportRow[]; score: number };

const RANK: Record<Level, number> = { high: 0, medium: 1, low: 2, pass: 3 };
/** An optional file you don't have costs no points. */
const counts = (card: SeoCard) => !(card.optional && card.status === "missing");

/** The score of the whole report, so it always lies between the scores of its areas. */
export function reportScore(cards: SeoCard[]) {
  const items = new Map(cards.filter(counts).flatMap((c) => c.items).map((i) => [i.id, i]));
  return items.size ? scoreOf([...items.values()]) : 0;
}
/** The same for the AI report, from its own checks only. */
export const aiScore = (cards: SeoCard[], closed: boolean) => Math.min(closed ? CLOSED : 100, reportScore(cards.map((c) => ({ ...c, items: c.items.filter((i) => i.id in AI_PLACE) }))));
/** The most a site can score that assistants can't read. */
export const CLOSED = 50;

/** Optional files and small things are minor, however many there are. */
const levelOf = (item: CheckItem, card: SeoCard): Level => (item.status === "pass" ? "pass" : !counts(card) || (item.status === "warn" && weightOf(item) < 1) ? "low" : item.status === "fail" ? "high" : "medium");

export function reportSections(report: SeoReport): ReportSection[] {
  const { ai } = report;
  const seen = new Set<string>();
  const offered = new Set<string>();
  const rows = report.cards.flatMap((card) => card.items.map((item) => ({ card, item }))).filter(({ item }) => (!ai || item.id in AI_PLACE) && !seen.has(item.id) && seen.add(item.id)).map(({ card, item }): ReportRow & { section: SeoSection | AiSection } => {
    const [name, why] = TEXT[item.id] ?? [];
    const better = item.status !== "pass" && !!card.made && !offered.has(card.id);
    if (better) offered.add(card.id);
    return { item, card, name: name ?? item.label, why: (ai && AI_WHY[item.id]) || why, level: levelOf(item, card), weight: weightOf(item), better, section: ai ? AI_PLACE[item.id] : BY_CHECK[item.id] ?? BY_CARD[card.id] ?? "search" };
  });
  return (ai ? AI_SECTIONS : SECTIONS).flatMap((s) => {
    const own = rows.filter((r) => r.section === s.id).sort((a, b) => RANK[a.level] - RANK[b.level]);
    const counted = own.filter((r) => counts(r.card)).map((r) => r.item);
    return own.length ? [{ ...s, rows: own, score: Math.min(ai?.closed && s.id === "access" ? CLOSED - 10 : 100, counted.length ? scoreOf(counted) : 100) }] : [];
  });
}

export const countLevels = (rows: ReportRow[]) => rows.reduce((n, r) => ({ ...n, [r.level]: n[r.level] + 1 }), { high: 0, medium: 0, low: 0, pass: 0 } as Record<Level, number>);

/** What to fix first: serious problems on top, heavier ones before lighter ones. */
export const urgentRows = (rows: ReportRow[]) => rows.filter((r) => r.level === "high" || r.level === "medium").sort((a, b) => RANK[a.level] - RANK[b.level] || b.weight - a.weight);

/** The part of a report that everyone may see. Built field by field, so nothing else can slip in. */
export function previewOf(report: SeoReport, problems: number): SeoPreview {
  const sections = reportSections(report);
  const rows = sections.flatMap((s) => s.rows);
  return {
    counts: countLevels(rows),
    areas: sections.map(({ id, name, score }) => ({ id, name, score })),
    first: urgentRows(rows).slice(0, problems).map(({ item, name, level }) => ({ id: item.id, name, detail: item.detail, level })),
  };
}
