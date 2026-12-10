import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Read a product's public website and pull what a listing needs: name, tagline, description,
 * logo, social links and a contact email. Plain HTML metadata (Open Graph, <title>, icons,
 * links), so it is instant and free. No AI call is needed for these fields.
 *
 * Safety (this fetches a user-supplied URL from our server):
 * - https only, standard port, no credentials in the URL
 * - every hop (redirects followed manually, max 3) must resolve to a PUBLIC IP address
 * - 6 s timeout, HTML only, at most 600 KB read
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

const MAX_BYTES = 600 * 1024;
const TIMEOUT_MS = 6000;
const UA = "Mozilla/5.0 (compatible; CleanLaunchBot/1.0; +https://cleanlaunch.vercel.app)";

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fe80") || v.startsWith("fc") || v.startsWith("fd")) return true;
    const mapped = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateIp(mapped[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) ||            // link-local / cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

async function assertPublic(url: URL) {
  if (url.protocol !== "https:") throw new Error("https_only");
  if (url.username || url.password || (url.port && url.port !== "443")) throw new Error("bad_url");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("private");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error("private");
}

async function fetchHtml(input: string): Promise<{ html: string; finalUrl: URL }> {
  let url = new URL(input);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (let hop = 0; hop <= 3; hop++) {
    await assertPublic(url);
    const res = await fetch(url, { redirect: "manual", signal, headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" } });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error("bad_redirect");
      url = new URL(loc, url);
      continue;
    }
    if (!res.ok) throw new Error(`status_${res.status}`);
    if (!(res.headers.get("content-type") ?? "").includes("html")) throw new Error("not_html");
    // Read at most MAX_BYTES: <head> metadata is always near the top.
    const reader = res.body?.getReader();
    if (!reader) throw new Error("empty");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    void reader.cancel().catch(() => {});
    return { html: new TextDecoder().decode(Buffer.concat(chunks)), finalUrl: url };
  }
  throw new Error("too_many_redirects");
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

/** Attributes of every <tag ...> in the document (tiny, dependency-free tag scanner). */
function tags(html: string, name: string) {
  const out: Record<string, string>[] = [];
  for (const m of html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "gi"))) {
    const attrs: Record<string, string> = {};
    for (const a of m[1].matchAll(/([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? "";
    out.push(attrs);
  }
  return out;
}

const SOCIAL: [keyof SiteInfo["socials"], RegExp][] = [
  ["x", /^https:\/\/(www\.)?(x|twitter)\.com\/(?!share|intent|home|search|hashtag)[A-Za-z0-9_]{1,15}\/?$/],
  ["linkedin", /^https:\/\/([a-z]+\.)?linkedin\.com\/(company|in)\/[^/?#\s]+\/?$/],
  ["github", /^https:\/\/(www\.)?github\.com\/[A-Za-z0-9-]{1,39}\/?$/],
  ["instagram", /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.]{1,30}\/?$/],
  ["youtube", /^https:\/\/(www\.)?youtube\.com\/(@|c\/|channel\/)[^/?#\s]+\/?$/],
  ["facebook", /^https:\/\/(www\.)?facebook\.com\/[A-Za-z0-9.]{3,}\/?$/],
];

const clip = (s: string | undefined, max: number) => (s && s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

export async function readSiteInfo(input: string): Promise<SiteInfo> {
  const { html, finalUrl } = await fetchHtml(input);
  const abs = (href?: string) => {
    if (!href) return undefined;
    try {
      const u = new URL(href, finalUrl);
      return u.protocol === "https:" ? u.toString() : undefined;
    } catch {
      return undefined;
    }
  };

  const meta = new Map<string, string>();
  for (const t of tags(html, "meta")) {
    const key = (t.property ?? t.name ?? t.itemprop ?? "").toLowerCase();
    if (key && t.content && !meta.has(key)) meta.set(key, decode(t.content));
  }
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");

  // Name: og:site_name, else the part of <title> before a separator.
  const titleParts = title.split(/\s+[|\-–—:·]\s+/).map((p) => p.trim()).filter(Boolean);
  const name = meta.get("og:site_name") || meta.get("application-name") || titleParts[0] || undefined;
  const description = meta.get("description") || meta.get("og:description") || meta.get("twitter:description");
  // Tagline: the title's second half, else og:title, else the description's first sentence. Never just the name again.
  const same = (x?: string) => !x || x.toLowerCase().replace(/\W/g, "") === (name ?? "").toLowerCase().replace(/\W/g, "");
  const firstSentence = description?.match(/^(.{20,120}?[.!?])(\s|$)/)?.[1];
  const withoutBrand = (t?: string) => t?.split(/\s+[|\-–—:·]\s+/).map((p) => p.trim()).filter((p) => p && !same(p)).join(" · ");
  const tagline = [withoutBrand(title), withoutBrand(meta.get("og:title")), firstSentence].find((t) => t && !same(t) && t.length <= 120);

  // Logo: biggest apple-touch-icon / icon, else og:image as a last resort.
  const icons = tags(html, "link")
    .filter((l) => /(^|\s)(apple-touch-icon|icon|shortcut icon)(\s|$)/i.test(l.rel ?? ""))
    .map((l) => ({ href: abs(l.href), size: Number((l.sizes ?? "").split("x")[0]) || (/apple/i.test(l.rel ?? "") ? 180 : 32), svg: /svg/i.test(l.type ?? l.href ?? "") }))
    .filter((i) => i.href && !i.svg)
    .sort((a, b) => b.size - a.size);
  const logo = icons[0]?.href ?? abs(meta.get("og:image"));

  const socials: SiteInfo["socials"] = {};
  let email: string | undefined;
  for (const a of tags(html, "a")) {
    const href = (a.href ?? "").trim();
    if (!email && href.toLowerCase().startsWith("mailto:")) {
      const e = decodeURIComponent(href.slice(7).split("?")[0]).trim();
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

/** Download a logo (same safety rules) and return it as a data: URL the browser can turn into a File. */
export async function fetchLogoDataUrl(src: string): Promise<string | undefined> {
  try {
    const url = new URL(src);
    await assertPublic(url);
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": UA } });
    const type = (res.headers.get("content-type") ?? "").split(";")[0];
    if (!res.ok || !/^image\/(png|jpeg|webp)$/.test(type)) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 1024 * 1024) return undefined;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return undefined;
  }
}
