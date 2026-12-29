import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/seo";
import { DaySky } from "@/components/day-sky";
import { Icon } from "@/components/icon";
import { JsonLd } from "@/components/json-ld";
import { ReportTabs } from "@/components/tools/report-sheet";
import { SeoBoard } from "@/components/tools/seo-board";
import board from "@/components/tools/seo-board.module.css";
import { env } from "@/lib/env";
import { hasServerEnv } from "@/lib/server-env";
import { LiftOff } from "../tools/tool-list";
import { Console } from "./console";
import styles from "../tools/tools-page.module.css";

const title = "SEO dashboard: check your site in detail";
const description = "Check Google listing, broken links, titles, schema, sitemap, speed and AI files in one go. See what to fix first, with improved files you can copy.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/seo" },
  openGraph: pageOpenGraph("/seo", { title, description }),
};

const FAQ = [
  ["Do I need an account?", "Not for your score, your score by area and your three most important problems. How to fix them, the better versions of your files and the complete PDF come with the full report."],
  ["Do you change anything on my website?", "No. We only read your public pages and files. You copy or download the better version and publish it yourself."],
  ["How many pages do you check?", "The page you enter in full, and up to 60 pages in all for broken links, repeated titles and missing text. We follow your links first, then your sitemap."],
  ["Will this put me first on Google?", "Nobody can promise that. These files make sure search engines and AI assistants can reach and understand your site. Your content and the sites that link to you matter more."],
  ["Do I need llms.txt, llms-full.txt and facts.json?", "No, they are optional, and Google doesn't use them. They cost little to publish, so we make them for you, but your score doesn't drop without them."],
  ["Where are my edits saved?", "In this browser only, for the last five websites. Clearing your browser data deletes them, so download the file when you are done."],
  ["Why does it keep my own robots.txt lines?", "They may be there for a reason. We only add what is missing at the end, such as your sitemap or access for AI search."],
] as const;

export default function SeoPage() {
  const url = `${env.NEXT_PUBLIC_SITE_URL}/seo`;
  return (
    <>
      <JsonLd
        data={[
          { "@context": "https://schema.org", "@type": "WebApplication", name: "Launchevo SEO dashboard", description, url, applicationCategory: "BusinessApplication", operatingSystem: "Any" },
          { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
        ]}
      />
      <ReportTabs now="/seo" />
      <SeoBoard kind="seo" googleSpeed={hasServerEnv("PAGESPEED_API_KEY")}>
        <DaySky />
        <div className={styles.scene}>
          <div>
            <span className={board.eyebrow}>SEO dashboard</span>
            <h1>What do Google and AI see?</h1>
            <p>Every check in one place: what to fix first, and better files to copy.</p>
          </div>
          <Console />
        </div>
      </SeoBoard>
      <section className={styles.faq} aria-labelledby="good-to-know">
        <h2 id="good-to-know">Good to know</h2>
        {FAQ.map(([q, a]) => (
          <details key={q}>
            <summary>{q}<Icon name="plus" size={16} /></summary>
            <p className="muted">{a}</p>
          </details>
        ))}
      </section>
      <LiftOff />
    </>
  );
}
