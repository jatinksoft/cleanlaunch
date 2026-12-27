import { parseRobots, robotsVerdict } from "./robots";

/** Which links belong in a sitemap, and the file itself. Pure: the caller loads the pages. */

export const MAX_SITEMAP_PAGES = 500;

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");
const FILE = /\.(?!html?$|php$|aspx?$)[a-z0-9]{2,5}$/i;
const PRIVATE = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(admin|wp-admin|wp-login\.php|wp-json|api|cdn-cgi|account|dashboard|settings|my-account|orders|wishlist|cart|checkout|log-?in|log-?out|sign-?(in|up|out)|register|auth|search)(\/|$)/i;

/** Sign-in, cart and similar pages: no place in a sitemap, and sending visitors there is normal. */
export const isPrivatePath = (path: string) => PRIVATE.test(path);

/** /blog/page/2/ and /2026/09/17/ only list what other pages say: a sitemap can do without them. */
export const isArchivePath = (path: string) => /\/(page\/\d+|(19|20)\d{2}(\/\d{2}){1,2})\/?$/i.test(path);

/** The same page with and without a slash at the end is one page. */
export const pageKey = (url: string) => {
  const u = new URL(url);
  return bare(u.host) + (u.pathname.replace(/\/+$/, "") || "/");
};

/**
 * Public pages of the same website. Links with a query are left out: they are mostly filters, sorting and
 * tracking, which should not be in a sitemap.
 */
export function sitemapLinks(hrefs: string[], base: URL, robots: string | null): string[] {
  const groups = parseRobots(robots ?? "");
  const found = new Map<string, string>();
  for (const href of hrefs) {
    if (href.length > 500 || !URL.canParse(href, base)) continue;
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol) || bare(u.host) !== bare(base.host) || u.username || u.search) continue;
    if (FILE.test(u.pathname) || PRIVATE.test(u.pathname) || u.pathname.includes("//")) continue;
    if (!robotsVerdict(groups, "Googlebot", u.pathname).allowed) continue;
    const url = base.origin + u.pathname; // one scheme and host for the whole file
    if (!found.has(pageKey(url))) found.set(pageKey(url), url);
  }
  return [...found.values()];
}

/** Did we read the file to its end? WordPress plugins sign theirs with a comment. */
export const isWholeSitemap = (xml: string) => /<\/(urlset|sitemapindex)>\s*(<!--[^>]{0,300}-->\s*){0,5}$/i.test(xml.slice(-2000));

/** Addresses in an existing sitemap. Null for an index of sitemaps, a file we only read in part, or one we can't make sense of. */
export function sitemapUrls(xml: string): string[] | null {
  if (!isWholeSitemap(xml) || /<sitemapindex\b/i.test(xml)) return null;
  const plain = xml.replace(/<!\[CDATA\[|\]\]>/g, "");
  const urls = [...plain.matchAll(/<loc>\s*([^<\s]{1,2000})\s*<\/loc>/gi)].map((m) => m[1].replaceAll("&amp;", "&")).filter((u) => URL.canParse(u));
  return urls.length || !/<loc\b/i.test(plain) ? urls : null;
}

const entry = (url: string) => `  <url><loc>${escapeXml(url)}</loc></url>`;
const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** The site's own sitemap with pages added at the end. Undefined when the file isn't a complete list of pages. */
export function addToSitemap(xml: string, urls: string[]): string | undefined {
  const end = /[ \t]*<\/urlset>\s*$/i.exec(xml);
  // A sitemap written as <sm:urlset> would need its prefix on ours too: leave that to its owner.
  return end ? `${xml.slice(0, end.index).trimEnd()}\n${urls.map(entry).join("\n")}\n</urlset>\n` : undefined;
}

/** No lastmod, priority or changefreq: we don't know the real dates, and Google ignores the other two. */
export const buildSitemap = (urls: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(entry).join("\n")}\n</urlset>\n`;

