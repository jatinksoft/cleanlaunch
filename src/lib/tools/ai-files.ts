import type { PageText } from "@/lib/html-scan";
import type { CheckItem, CheckStatus } from "./checks";
import { AI_SEARCH_BOTS, AI_TRAINING_BOTS } from "./generators";
import { mainBlocks } from "./kit";
import { parseRobots, robotsVerdict } from "./robots";

/** The files on a website that AI crawlers look for. Pure: the caller loads them. */

/** Markdown links in an llms.txt, as absolute addresses. */
export function llmsLinks(text: string, base: URL): string[] {
  const urls = [...text.matchAll(/\]\(([^()\s]{1,500})\)/g)].flatMap((m) => (URL.canParse(m[1], base) ? [new URL(m[1], base)] : []));
  return [...new Set(urls.filter((u) => /^https?:$/.test(u.protocol)).map(String))];
}

/** For a file we couldn't load, which is not the same as a file that isn't there. */
export const UNREAD = "We couldn't read it just now: the site was slow or refused us.";
export const RETRY = "Open the file in your browser. If it loads there, run this check again.";

export const sitemapLines = (robots: string | null | undefined) => [...new Set([...(robots ?? "").matchAll(/^[ \t]*sitemap[ \t]*:[ \t]*(\S{1,500})/gim)].map((m) => m[1]))];
export const sitemapLine = (robots: string | null | undefined): string | undefined => sitemapLines(robots)[0];
export const noSitemap = (robots: string | null | undefined) => (sitemapLine(robots) ? "robots.txt names a sitemap, but it doesn't open." : "No sitemap in robots.txt or at /sitemap.xml.");

type Input = { path: string; robots: string | null | undefined; sitemap: string | null | undefined; llms: string | null | undefined; llmsFull: boolean | undefined; links: string[]; badLinks: number; checkedLinks: number; schemaTypes: string[] };

export function aiFileItems(f: Input): CheckItem[] {
  const items: CheckItem[] = [];
  const add = (group: string, id: string, label: string, status: CheckStatus, detail: string, fix: string) => items.push({ group, id, label, status, detail, fix: status === "pass" ? undefined : fix });
  const groups = parseRobots(f.robots ?? "");
  const blocked = (bots: string[]) => bots.filter((b) => !robotsVerdict(groups, b, f.path).allowed);

  const FILES = "Files";
  const unread = (id: string, label: string) => add(FILES, id, label, "warn", UNREAD, RETRY);
  if (f.robots === undefined) unread("robots", "robots.txt");
  else add(FILES, "robots", "robots.txt", f.robots !== null ? "pass" : "warn", f.robots !== null ? "Found." : "Not found, so every crawler may read everything.", "Add a robots.txt that says what crawlers may read and links your sitemap.");
  const listed = (f.sitemap?.match(/<loc>/gi) ?? []).length;
  if (f.sitemap === undefined) unread("sitemap", "Sitemap");
  else add(FILES, "sitemap", "Sitemap", f.sitemap !== null ? "pass" : "warn", f.sitemap === null ? noSitemap(f.robots) : /<sitemapindex\b/i.test(f.sitemap) ? "Found. It is a list of several sitemaps." : listed ? `Found, with ${listed} addresses in the part we read.` : "Found.", "Publish a sitemap.xml with your public pages.");

  const titled = /^\uFEFF?\s*# \S/.test(f.llms ?? "");
  const llmsProblem = f.llms == null ? "" : !titled ? "It doesn't start with a “# Name” heading." : !f.links.length ? "It links to no pages." : f.badLinks ? `${f.badLinks} of the first ${f.checkedLinks} links lead to a missing page.` : "";
  if (f.llms === undefined) unread("llms", "llms.txt");
  else add(FILES, "llms", "llms.txt", f.llms !== null && !llmsProblem ? "pass" : "warn", f.llms === null ? "Not found. It is optional: a short guide to your site for AI tools." : llmsProblem || `Found, with ${f.links.length} links.`, f.llms === null ? "Publish one with your key facts and pages." : "Start with “# Your name”, add a one-line summary, then a list of links that work.");
  if (f.llmsFull === undefined) unread("llmsFull", "llms-full.txt");
  else add(FILES, "llmsFull", "llms-full.txt", f.llmsFull ? "pass" : "warn", f.llmsFull ? "Found." : "Not found. It is optional: your main pages as one plain text file.", "Use the file we made from your pages below.");

  const ACCESS = "Who may read this page";
  // A robots.txt we couldn't read may say anything.
  const known = f.robots !== undefined;
  const search = blocked(AI_SEARCH_BOTS);
  if (known) add(ACCESS, "bots", "AI search and assistants", search.length ? "fail" : "pass", search.length ? `robots.txt blocks ${search.join(", ")}.` : "Allowed, so they can quote and link to you.", "Allow these crawlers if you want to appear in AI answers.");
  const training = blocked(AI_TRAINING_BOTS);
  // A choice, not a mistake: it never costs points.
  if (known) add(ACCESS, "training", "AI training", "pass", training.length ? `You block ${training.join(", ")}. That is your choice and doesn't stop AI search.` : "Allowed. You can block it and still appear in AI search.", "");

  add("Facts for machines", "schema", "Structured data", f.schemaTypes.length ? "pass" : "warn", f.schemaTypes.length ? `Found ${f.schemaTypes.slice(0, 4).join(", ")}.` : "None found on this page.", "Add Organization and product data as JSON-LD.");
  return items;
}

const MAX_PAGE = 12_000;

/** One Markdown file with the readable text of each page. */
export function buildLlmsFull(name: string, summary: string, pages: { title: string; url: string; page: PageText }[]): string {
  const seen = new Set<string>(); // banners and calls to action repeat on every page
  const sections = pages.map(({ title, url, page }) => {
    let body = "";
    const blocks = mainBlocks(page);
    // Menus and "Skip to content" come before the main heading.
    for (const b of blocks.slice(Math.max(0, blocks.findIndex((x) => x.tag === "h1")))) {
      if (b.tag === "button" || (b.text.length > 25 && seen.has(b.text))) continue;
      seen.add(b.text);
      const line = b.tag === "li" ? `- ${b.text}\n` : /^(h[1-6]|summary|dt)$/.test(b.tag) ? `\n### ${b.text}\n\n` : `${b.text}\n\n`;
      if (body.length + line.length > MAX_PAGE) break;
      body += line;
    }
    return `## ${title}\n\nSource: ${url}\n\n${body.trim()}`;
  });
  return `# ${name}\n\n${summary ? `> ${summary}\n\n` : ""}${sections.join("\n\n---\n\n")}\n`.replace(/\n{3,}/g, "\n\n");
}
