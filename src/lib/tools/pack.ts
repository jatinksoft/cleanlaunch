import type { AiFilesReport, CheckItem, KitReport, QA, SiteReport, SitemapReport } from "./checks";
import { buildFaqHtml, buildFaqSchema, buildLlmsTxt, buildMetaTags, buildRobotsTxt, buildSiteSchema } from "./generators";
import { buildSitemap } from "./sitemap";

/** The files made from a kit report. The AI SEO kit passes edited text, the SEO growth kit the page's own. */
export function kitFiles(report: KitReport, { title, description, faq, software }: { title: string; description: string; faq: QA[]; software: boolean }) {
  const answered = faq.filter((f) => f.q.trim() && f.a.trim());
  return {
    answered: answered.length,
    tags: buildMetaTags({ title, description, url: report.url, siteName: report.name, image: report.image ?? "" }),
    schema: buildSiteSchema({ name: report.name, description, url: report.url, logo: report.logo, image: report.image, email: report.email, socials: Object.values(report.socials), software }),
    faq: answered.length ? `${buildFaqHtml(answered)}\n\n${buildFaqSchema(answered)}` : "",
    llms: buildLlmsTxt({ name: report.name, summary: description, details: answered.map((f) => `**${f.q.trim()}** ${f.a.trim()}`).join("\n\n"), links: [{ title: "Home", url: report.url, note: "" }, ...report.pages] }),
  };
}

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
  const made = kitFiles(kit, { title: kit.title, description: kit.description, faq: kit.faq, software: true });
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
    { name: "head-tags.html", where: "Inside the <head> of this page.", text: made.tags },
    { name: "schema.html", where: "Inside the <head>. Remove SoftwareApplication if you don't sell an app.", text: made.schema },
    !!made.faq && { name: "faq.html", where: "In your page's text, with its schema.", text: made.faq },
    !!sitemap?.pages.length && !sitemap.existing && { name: "sitemap.xml", where: "Root of your site. Then submit it in Google Search Console.", text: buildSitemap(sitemap.pages.map((p) => p.url)) },
    missing.length > 0 && { name: "sitemap-missing-pages.txt", where: "Pages we found that your sitemap lacks. Add the ones you want in search results.", text: `${missing.join("\n")}\n` },
    lacks("robots") && { name: "robots.txt", where: "Root of your site.", text: buildRobotsTxt({ search: true, aiSearch: true, aiTraining: true, blockedPaths: "", sitemap: `${origin}/sitemap.xml` }) },
    lacks("llms") && { name: "llms.txt", where: "Root of your site.", text: made.llms },
    !!aifiles?.llmsFull && { name: "llms-full.txt", where: "Root of your site.", text: aifiles.llmsFull },
  ];
  return files.filter((f) => !!f);
}
