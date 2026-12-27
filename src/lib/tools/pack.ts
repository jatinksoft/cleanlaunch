import type { AiFilesReport, CheckItem, KitReport, QA, SiteReport, SitemapReport } from "./checks";
import { buildFaqHtml, buildFaqSchema, buildLlmsTxt, buildMetaTags, buildRobotsTxt, buildSiteSchema } from "./generators";
import { surePrice } from "./kit";
import { isCompanyType } from "./schema-types";
import { buildSitemap } from "./sitemap";

/**
 * Does the page sell software? Only then may the schema say so: calling an agency or a newspaper an app is a false
 * statement to Google. It must use such a word about itself and name a price or have a pricing page.
 */
export const sellsSoftware = (k: KitReport) => {
  const says = [k.title, k.description, k.what, k.tagline].join(" ");
  return /\b(software|apps?|saas|platform|api|plugin|extension|(web|online) tool)\b/i.test(says) && !/\b(agency|agencies|studio|consult(ing|ancy|ants?)|development company|newspaper|magazine)\b/i.test(says) && (k.pages.some((p) => p.title === "Pricing") || surePrice(k.price));
};

/** An icon file is no logo for Google, which needs an image of at least 112 pixels. Many addresses name the size. */
export function usableLogo(logo: string | undefined): string | undefined {
  const size = /[^0-9](\d{2,4})x\d{2,4}(?!\d)|[?&]w(?:idth)?=(\d{2,4})(?!\d)/i.exec(logo ?? "");
  return logo && !/\.ico(\?|$)/i.test(logo) && !(size && Number(size[1] ?? size[2]) < 112) ? logo : undefined;
}

/** The files made from a kit report. The AI SEO kit passes edited text, the SEO growth kit the page's own. */
export function kitFiles(report: KitReport, { title, description, faq, software, company, website }: { title: string; description: string; faq: QA[]; software: boolean; company?: boolean; website?: boolean }) {
  const answered = faq.filter((f) => f.q.trim() && f.a.trim());
  return {
    answered: answered.length,
    // A title that is far too long is no headline for a share card either.
    tags: buildMetaTags({ title, shareTitle: title.length > 90 ? report.name : title, description, url: report.url, siteName: report.name, image: report.image ?? "" }),
    schema: buildSiteSchema({ company, website, name: report.name, description, url: report.url, logo: usableLogo(report.logo), image: report.image, email: report.email, socials: Object.values(report.socials), software }),
    faq: answered.length ? `${buildFaqHtml(answered)}\n\n${buildFaqSchema(answered)}` : "",
    llms: buildLlmsTxt({ name: report.name, summary: description, details: answered.map((f) => `**${f.q.trim()}** ${f.a.trim()}`).join("\n\n"), links: [{ title: "Home", url: report.url, note: "" }, ...report.pages.filter((p) => p.url !== report.url)] }),
  };
}

/** "og:title" for its meta tag, "title" and "canonical" for theirs. */
export const tagKey = (line: string) => (line.startsWith("<title>") ? "title" : line.startsWith("<link") ? "canonical" : (/(?:name|property)="([^"]+)"/.exec(line)?.[1] ?? ""));

export type PackInput = { kit: KitReport; site?: SiteReport; aifiles?: AiFilesReport; sitemap?: SitemapReport };
export type PackFile = { name: string; text: string; where: string };

/** The checkers partly look at the same thing under different ids. */
const TOPIC: Record<string, string> = { listed: "indexable" };

/** Every open point once, problems first. */
export function openPoints({ site, kit, aifiles }: PackInput): CheckItem[] {
  const seen = new Set<string>();
  const items = [site, kit, aifiles].flatMap((r) => r?.items ?? []).filter((i) => {
    const key = TOPIC[i.id] ?? i.id;
    if (site && i.id === "meta") return false; // the website check names title and description one by one
    if (i.status === "pass" || !i.fix || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return items.sort((a, b) => Number(b.status === "fail") - Number(a.status === "fail"));
}

export const packScore = ({ site, kit, aifiles }: PackInput) => {
  const scores = [site, kit, aifiles].flatMap((r) => (r ? [r.score] : []));
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
};

/** Root files are only made when the site lacks them: replacing a complete sitemap with ours would do harm. */
export function packFiles(input: PackInput): PackFile[] {
  const { kit, aifiles, sitemap } = input;
  const has = kit.present ?? { tags: [], types: [] };
  const company = has.company || has.types.some(isCompanyType);
  const made = kitFiles(kit, { title: kit.title, description: kit.description, faq: kit.faq, software: sellsSoftware(kit) && !has.types.some((t) => /Application$/.test(t)), website: !has.types.includes("WebSite") });
  // Only tags the page lacks, plus a better title or description: a second og:title next to theirs would do harm.
  const newTags = made.tags.split("\n").filter((l) => !has.tags.includes(tagKey(l)) || (l.startsWith("<title>") && kit.title !== kit.pageTitle) || (tagKey(l) === "description" && kit.description !== kit.metaDescription)).join("\n");
  const origin = new URL(kit.url).origin;
  const points = openPoints(input);
  const lacks = (id: string) => aifiles?.items.some((i) => i.id === id && i.status !== "pass" && /^(Not found|None)/.test(i.detail));
  const missing = sitemap?.existing?.missing ?? [];
  const files: (PackFile | false | undefined)[] = [
    {
      name: "fix-list.txt",
      where: "Start here: what to fix, most important first.",
      text: [`SEO fix list for ${kit.name} (${kit.url})`, `Score: ${packScore(input)} of 100`, "", ...(points.length ? points.map((p, i) => `${i + 1}. [${p.status === "fail" ? "Fix" : "Improve"}] ${p.label}\n   ${p.detail}\n   ${p.fix}\n`) : ["Nothing to fix."])].join("\n"),
    },
    !!newTags && { name: "head-tags.html", where: "Inside the <head> of this page. A title or description here replaces yours; the rest is new.", text: newTags },
    !company && { name: "schema.html", where: "Inside the <head>, next to any schema you have.", text: made.schema },
    !!made.faq && { name: "faq.html", where: "In your page's text, with its schema.", text: made.faq },
    !!sitemap?.pages.length && !sitemap.existing && { name: "sitemap.xml", where: "Root of your site. Then submit it in Google Search Console.", text: buildSitemap(sitemap.pages.map((p) => p.url)) },
    missing.length > 0 && { name: "sitemap-missing-pages.txt", where: "Pages we found that your sitemap lacks. Add the ones you want in search results.", text: `${missing.join("\n")}\n` },
    lacks("robots") && { name: "robots.txt", where: "Root of your site.", text: buildRobotsTxt({ search: true, aiSearch: true, aiTraining: true, blockedPaths: "", sitemap: `${origin}/sitemap.xml` }) },
    lacks("llms") && { name: "llms.txt", where: "Root of your site.", text: made.llms },
    !!aifiles?.llmsFull && { name: "llms-full.txt", where: "Root of your site.", text: aifiles.llmsFull },
  ];
  return files.filter((f) => !!f);
}
