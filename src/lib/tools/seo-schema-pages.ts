import type { CheckItem, PageSchema } from "./checks";
import { jsonLdTag } from "./generators";
import type { PageAudit } from "./seo-audit";
import { isCompanyType } from "./schema-types";
import { pageKey } from "./sitemap";

/** Schema for each page the crawl opened: what it says about itself, and the block it lacks. Pure. */

/** These describe the whole site and are usually the same on every page. */
const isSitewide = (t: string) => isCompanyType(t) || ["WebSite", "ImageObject", "Person"].includes(t);
const ARTICLE = /^\/(?:[a-z]{2}\/)?(blog|news|articles?|posts?|guides?|insights)\/[^/]+/i;
const LIST = /^\/(?:[a-z]{2}\/)?(blog|news|articles?|posts?|guides?|insights)\/?$/i;
/** Nobody searches for these: fine without schema. */
export const LEGAL = /(privacy|terms|cookie|legal|refund|gdpr|disclaimer|imprint|polic(y|ies))/i;
const isArticle = (t: string) => /^(Article|BlogPosting|NewsArticle|TechArticle|Report|HowTo)$/.test(t);

const kindOf = (path: string) => (LIST.test(path) ? "CollectionPage" : /\/about(-us)?\/?$/i.test(path) ? "AboutPage" : /\/contact(-us)?\/?$/i.test(path) ? "ContactPage" : "WebPage");
const short = (p: PageAudit) => (p.heading && p.heading.length <= 60 ? p.heading : p.title.split(/\s+[|–—-]\s+/)[0]) || new URL(p.url).pathname;
const date = (s: string | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) && !Number.isNaN(Date.parse(s)) ? s : undefined);

export function schemaPages(all: PageAudit[], checked: string, site: { name: string; url: string; logo?: string }): PageSchema[] {
  const home = `${new URL(site.url).origin}/`;
  const byKey = new Map(all.map((p) => [pageKey(p.url), p]));
  return all.filter((p) => p.listed && p.title && pageKey(p.url) !== pageKey(checked)).sort((a, b) => a.url.localeCompare(b.url)).map((p) => {
    const path = new URL(p.url).pathname;
    const own = p.types.filter((t) => !isSitewide(t));
    const article = ARTICLE.test(path);
    const lacksArticle = article && !own.some(isArticle);
    const base = { url: p.url, types: p.types, current: p.schema };
    // Pages with schema of their own are left alone: a second description of the same thing only confuses.
    if (LEGAL.test(path) || (own.length && !lacksArticle)) return base;

    const publisher = { "@type": "Organization", name: site.name, url: home, logo: site.logo };
    const steps = path.split("/").filter(Boolean);
    const parents = steps.slice(0, -1).flatMap((_, i) => byKey.get(pageKey(`${home}${steps.slice(0, i + 1).join("/")}`)) ?? []).filter((x) => x.listed && x.title);
    const crumbs = [{ name: "Home", item: home }, ...[...parents, p].map((x) => ({ name: short(x), item: x.url }))];
    const graph = [
      lacksArticle
        ? { "@type": /^\/(?:[a-z]{2}\/)?(blog|posts?)\//i.test(path) ? "BlogPosting" : "Article", headline: p.heading || p.title, description: p.description || undefined, url: p.url, mainEntityOfPage: p.url, image: p.image, datePublished: date(p.published), dateModified: date(p.modified), author: p.author ? { "@type": "Person", name: p.author } : undefined, publisher }
        : { "@type": kindOf(path), "@id": `${p.url}#webpage`, url: p.url, name: p.title, description: p.description || undefined, isPartOf: { "@type": "WebSite", name: site.name, url: home } },
      ...(own.includes("BreadcrumbList") || path === "/" ? [] : [{ "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, ...c })) }]),
    ];
    const missing = lacksArticle ? [!date(p.published) && "datePublished", !p.author && "author"].filter(Boolean) : [];
    const note = missing.length ? `We didn't find ${missing.join(" or ")} on the page. Add the real one.` : /\/(pricing|plans)\/?$/i.test(path) ? "Add your real prices as offers on your product's schema. We don't guess them." : undefined;
    return { ...base, made: jsonLdTag({ "@context": "https://schema.org", "@graph": graph }), note };
  });
}

export function schemaPagesItem(pages: PageSchema[]): CheckItem | undefined {
  if (!pages.length) return undefined;
  const lacking = pages.filter((p) => p.made).map((p) => new URL(p.url).pathname);
  return {
    group: "", id: "schemaPages", label: "Each page describes itself", status: lacking.length ? "warn" : "pass",
    detail: lacking.length ? `${lacking.length} of the ${pages.length} other pages we opened have no schema about their own content: ${lacking.slice(0, 5).join(", ")}${lacking.length > 5 ? " and more" : ""}.` : `The ${pages.length} other pages we opened are fine.`,
    fix: lacking.length ? "Pick a page in the list to get its block. It goes into that page's HTML, not into a separate file." : undefined,
  };
}
