/** Pure text builders behind the "create" tools. No DOM and no dependencies. */

import type { QA } from "./checks";

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
export const escapeAttr = (s: string) => oneLine(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type MetaInput = { title: string; /** For og:title, when the page title does not suit it. */ shareTitle?: string; description: string; url: string; siteName: string; image: string };

export function buildMetaTags(m: MetaInput): string {
  const tag = (attr: "name" | "property", key: string, value: string) => (value.trim() ? `<meta ${attr}="${key}" content="${escapeAttr(value)}">` : "");
  return [
    m.title.trim() && `<title>${escapeAttr(m.title)}</title>`,
    tag("name", "description", m.description),
    m.url.trim() && `<link rel="canonical" href="${escapeAttr(m.url)}">`,
    tag("property", "og:type", "website"),
    tag("property", "og:site_name", m.siteName),
    tag("property", "og:title", m.shareTitle ?? m.title),
    tag("property", "og:description", m.description),
    tag("property", "og:url", m.url),
    tag("property", "og:image", m.image),
    tag("name", "twitter:card", m.image.trim() ? "summary_large_image" : "summary"),
  ].filter(Boolean).join("\n");
}

export const AI_TRAINING_BOTS = ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "Meta-ExternalAgent", "CCBot", "Bytespider"];
export const AI_SEARCH_BOTS = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User"];

export type RobotsInput = { search: boolean; aiSearch: boolean; aiTraining: boolean; blockedPaths: string; sitemap: string };

export function buildRobotsTxt(r: RobotsInput): string {
  const paths = [...new Set(r.blockedPaths.split("\n").map(oneLine).filter(Boolean).map((p) => (/^[/*]/.test(p) ? p : `/${p}`)))];
  const rules = (allowed: boolean) => (!allowed ? ["Disallow: /"] : paths.length ? paths.map((p) => `Disallow: ${p}`) : ["Disallow:"]);
  const group = (note: string, bots: string[], allowed: boolean) => [`# ${note}`, ...bots.map((b) => `User-agent: ${b}`), ...rules(allowed)].join("\n");
  // A crawler obeys only the most specific group that names it, so a bot gets its own group
  // (with the private paths repeated) whenever its rule differs from the general one.
  return [
    group(r.search ? "Search engines and everyone else" : "Nobody may crawl this site", ["*"], r.search),
    r.aiSearch !== r.search && group(r.aiSearch ? "AI search and assistants: allowed" : "AI search and assistants: blocked", AI_SEARCH_BOTS, r.aiSearch),
    r.aiTraining !== r.search && group(r.aiTraining ? "AI training: allowed" : "AI training: blocked", AI_TRAINING_BOTS, r.aiTraining),
    r.sitemap.trim() && `Sitemap: ${oneLine(r.sitemap)}`,
  ].filter(Boolean).join("\n\n") + "\n";
}

export type LlmsInput = { name: string; summary: string; details: string; links: { title: string; url: string; note: string }[] };

export function buildLlmsTxt(l: LlmsInput): string {
  const links = l.links
    .filter((k) => k.url.trim())
    .map((k) => `- [${oneLine(k.title || k.url).replace(/[[\]]/g, "")}](${oneLine(k.url).replace(/ /g, "%20").replace(/\)/g, "%29")})${k.note.trim() ? `: ${oneLine(k.note)}` : ""}`);
  return [
    `# ${oneLine(l.name) || "Your product"}`,
    l.summary.trim() && `> ${oneLine(l.summary)}`,
    l.details.trim(),
    links.length && `## Key pages\n\n${links.join("\n")}`,
  ].filter(Boolean).join("\n\n") + "\n";
}

export function buildFaqSchema(items: QA[]): string {
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items
      .filter((i) => i.q.trim() && i.a.trim())
      .map((i) => ({ "@type": "Question", name: oneLine(i.q), acceptedAnswer: { "@type": "Answer", text: i.a.trim() } })),
  };
  return jsonLdTag(data);
}

/** "<" is escaped so text that contains "</script>" can't end the tag early. */
export const jsonLdTag = (data: object) => `<script type="application/ld+json">\n${JSON.stringify(data, null, 2).replace(/</g, "\\u003c")}\n</script>`;

/** The same questions as visible HTML. FAQ markup should only describe text people can see on the page. */
export function buildFaqHtml(items: QA[]): string {
  const rows = items.filter((i) => i.q.trim() && i.a.trim()).map((i) => `  <h3>${escapeAttr(i.q)}</h3>\n  <p>${escapeAttr(i.a)}</p>`);
  return `<section>\n  <h2>Questions and answers</h2>\n${rows.join("\n")}\n</section>`;
}

export type SiteSchemaInput = { /** Left out when the page has them already. */ company?: boolean; website?: boolean; name: string; description: string; url: string; logo?: string; image?: string; email?: string; socials: string[]; software: boolean };

/** Company, website and (optionally) app as one linked graph. */
export function buildSiteSchema(s: SiteSchemaInput): string {
  const home = `${new URL(s.url).origin}/`;
  const org = { "@id": `${home}#organization` };
  return jsonLdTag({
    "@context": "https://schema.org",
    "@graph": [
      ...(s.company === false ? [] : [{ "@type": "Organization", ...org, name: s.name, url: home, description: oneLine(s.description) || undefined, logo: s.logo, email: s.email, sameAs: s.socials.length ? s.socials : undefined }]),
      ...(s.website === false ? [] : [{ "@type": "WebSite", "@id": `${home}#website`, name: s.name, url: home, publisher: org }]),
      ...(s.software ? [{ "@type": "SoftwareApplication", name: s.name, description: oneLine(s.description) || undefined, url: s.url, image: s.image, publisher: org }] : []),
    ],
  });
}

export const UTM_FIELDS = ["source", "medium", "campaign", "term", "content"] as const;
export type UtmValues = Record<(typeof UTM_FIELDS)[number], string>;

/** Lower case with hyphens: analytics tools count "LinkedIn" and "linkedin" as two sources. */
export const cleanUtm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "-");

export function buildUtmUrl(base: URL, values: UtmValues): string {
  const url = new URL(base);
  for (const f of UTM_FIELDS) {
    const value = cleanUtm(values[f]);
    if (value) url.searchParams.set(`utm_${f}`, value);
    else url.searchParams.delete(`utm_${f}`);
  }
  return url.toString();
}
