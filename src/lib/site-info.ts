import "server-only";
import { metaMap, scanHtml } from "@/lib/html-scan";
import { safeFetch } from "@/lib/safe-fetch";

/**
 * Read a product's public website and pull what a listing needs: name, tagline, description,
 * logo, social links and a contact email. Plain HTML metadata (Open Graph, <title>, icons,
 * links), so it is instant and free. No AI call is needed for these fields.
 * Safety rules for requesting a visitor's URL live in safe-fetch.ts.
 */

export type SiteInfo = {
  url: string;
  name?: string;
  tagline?: string;
  description?: string;
  logo?: string; // absolute https URL of the best icon/logo found
  socials: { x?: string; linkedin?: string; github?: string; instagram?: string; youtube?: string; facebook?: string };
  email?: string;
};

async function fetchHtml(input: string) {
  const res = await safeFetch(input, { accept: "text/html,application/xhtml+xml" });
  if (res.status < 200 || res.status >= 300) throw new Error(`status_${res.status}`);
  if (!(res.headers["content-type"] ?? "").includes("html")) throw new Error("not_html");
  return { html: res.body.toString("utf8"), finalUrl: res.url };
}

const SOCIAL: [keyof SiteInfo["socials"], RegExp][] = [
  ["x", /^https:\/\/(www\.)?(x|twitter)\.com\/(?!share|intent|home|search|hashtag)[A-Za-z0-9_]{1,15}\/?$/],
  ["linkedin", /^https:\/\/([a-z]+\.)?linkedin\.com\/(company|in)\/[^/?#\s]+\/?$/],
  ["github", /^https:\/\/(www\.)?github\.com\/(?!(login|join|signup|features|pricing|about|team|enterprise|topics|sponsors|marketplace|explore|security)\/?$)[A-Za-z0-9-]{1,39}\/?$/],
  ["instagram", /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.]{1,30}\/?$/],
  ["youtube", /^https:\/\/(www\.)?youtube\.com\/(@|c\/|channel\/)[^/?#\s]+\/?$/],
  ["facebook", /^https:\/\/(www\.)?facebook\.com\/[A-Za-z0-9.]{3,}\/?$/],
];

/** decodeURIComponent throws on a stray "%", and one broken mailto: link must not fail the whole page. */
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const clip = (s: string | undefined, max: number) => (s && s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

export async function readSiteInfo(input: string): Promise<SiteInfo> {
  const { html, finalUrl } = await fetchHtml(input);
  return siteInfoFromHtml(html, finalUrl);
}

/** The same fields from a page that is already loaded. */
export function siteInfoFromHtml(html: string, finalUrl: URL): SiteInfo {
  const abs = (href?: string) => {
    if (!href) return undefined;
    try {
      const u = new URL(href, finalUrl);
      return u.protocol === "https:" ? u.toString() : undefined;
    } catch {
      return undefined;
    }
  };

  const page = scanHtml(html, ["meta", "link", "a"]);
  const meta = metaMap(page);
  const title = page.title;

  // Name: og:site_name, else the part of <title> before a separator.
  const greeting = /^welcome to\s+/i;
  const titleParts = title.split(/\s+[|\-–—:·]\s+/).map((p) => p.trim().replace(greeting, "")).filter(Boolean);
  // "Digital agency in Pune | Acme" on acme.com: the part that matches the address is the name.
  const label = finalUrl.hostname.toLowerCase().replace(/^www\./, "").split(".")[0].replace(/[^a-z0-9]/g, "");
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const short = titleParts.filter((p) => p.length <= 40);
  // Best match first: on acme.com "Acme" beats "Acme Online Store". On acmeui.com "Acme" is the name too.
  const matching = label.length >= 3 ? (short.find((p) => plain(p) === label) ?? short.find((p) => plain(p).includes(label)) ?? short.find((p) => plain(p).length >= 5 && label.startsWith(plain(p)))) : undefined;
  // No match: a long first part is a slogan, so a short last part is the likelier name. Neither: no name is better than a wrong one.
  const wordsIn = (s: string | undefined) => s?.split(/\s+/).length ?? 0;
  const guessed = wordsIn(titleParts[0]) <= 4 ? titleParts[0] : wordsIn(titleParts.at(-1)) <= 3 ? titleParts.at(-1) : undefined;
  // "Acme Dental The Expert Advantage" on acmedental.com: the slogan behind the name is not part of it.
  const siteName = (full: string | undefined) => {
    const parts = full?.split(/\s+/) ?? [];
    const at = parts.findIndex((_, i) => parts.slice(0, i + 1).join("").toLowerCase().replace(/[^a-z0-9]/g, "") === label) + 1;
    return at && parts.length - at >= 3 ? parts.slice(0, at).join(" ") : full;
  };
  const name = siteName(meta.get("og:site_name")) || meta.get("application-name") || matching || guessed || undefined;
  const description = meta.get("description") || meta.get("og:description") || meta.get("twitter:description");
  // Tagline: the title's second half, else og:title, else the description's first sentence. Never just the name again.
  const same = (x?: string) => !x || x.replace(greeting, "").toLowerCase().replace(/\W/g, "") === (name ?? "").toLowerCase().replace(/\W/g, "");
  const firstSentence = description?.match(/^(.{20,120}?[.!?])(\s|$)/)?.[1];
  const withoutBrand = (t?: string) => t?.split(/\s+[|\-–—:·]\s+/).map((p) => p.trim()).filter((p) => p && !same(p)).join(" · ");
  const tagline = [withoutBrand(title), withoutBrand(meta.get("og:title")), firstSentence].find((t) => t && !same(t) && t.length <= 120);

  // Logo: biggest apple-touch-icon / icon, else og:image as a last resort.
  const icons = page.tags("link")
    .filter((l) => /(^|\s)(apple-touch-icon|icon|shortcut icon)(\s|$)/i.test(l.rel ?? ""))
    .map((l) => ({ href: abs(l.href), size: Number((l.sizes ?? "").split("x")[0]) || (/apple/i.test(l.rel ?? "") ? 180 : 32), svg: /svg/i.test(l.type ?? l.href ?? "") }))
    .filter((i) => i.href && !i.svg)
    .sort((a, b) => b.size - a.size);
  const logo = icons[0]?.href ?? abs(meta.get("og:image"));

  const socials: SiteInfo["socials"] = {};
  let email: string | undefined;
  for (const a of page.tags("a")) {
    const href = (a.href ?? "").trim();
    if (!email && href.toLowerCase().startsWith("mailto:")) {
      const e = safeDecode(href.slice(7).split("?")[0]).trim();
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) email = e.toLowerCase();
      continue;
    }
    const url = abs(href)?.replace(/\/$/, "");
    if (!url) continue;
    for (const [key, re] of SOCIAL) if (!socials[key] && re.test(url)) socials[key] = url.replace("://twitter.com", "://x.com").replace("://www.", "://");
  }

  return {
    url: finalUrl.toString(),
    name: clip(name, 60),
    tagline: clip(tagline, 120),
    description: clip(description, 1000),
    logo,
    socials,
    email,
  };
}

const MAX_IMAGE_BYTES = 1024 * 1024;

/** Download an image (same safety rules, 1 MB at most) and return it as a data: URL the browser can show or turn into a File. */
export async function fetchImageDataUrl(src: string, maxRedirects = 0): Promise<string | undefined> {
  try {
    const res = await safeFetch(src, { maxBytes: MAX_IMAGE_BYTES + 1, maxRedirects });
    const type = (res.headers["content-type"] ?? "").split(";")[0];
    if (res.status !== 200 || !/^image\/(png|jpeg|webp)$/.test(type)) return undefined;
    const buf = res.body;
    if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) return undefined;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return undefined;
  }
}
