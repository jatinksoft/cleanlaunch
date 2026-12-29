import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/seo";
import { DaySky } from "@/components/day-sky";
import { Icon } from "@/components/icon";
import { JsonLd } from "@/components/json-ld";
import { ReportTabs } from "@/components/tools/report-sheet";
import { SeoBoard } from "@/components/tools/seo-board";
import board from "@/components/tools/seo-board.module.css";
import { env } from "@/lib/env";
import { Console } from "../seo/console";
import { LiftOff } from "../tools/tool-list";
import styles from "../tools/tools-page.module.css";

const title = "AI report: can ChatGPT read and quote your site?";
const description = "Check your website for AI search: which assistants may read it, what they learn about you, and what to fix. Get a score, clear fixes and a PDF.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/ai-report" },
  openGraph: pageOpenGraph("/ai-report", { title, description }),
};

const FAQ = [
  ["What does the score mean?", "It is the share of checks your website passes, out of 100. Being open to AI crawlers, being listed in search and having readable text count the most: without them it stops at 50. It measures your website, not how often AI names you."],
  ["Do you ask ChatGPT about me?", "No. This report reads your website the way a crawler does. To see if assistants name you, use our AI visibility checker: it writes the questions, and you run them in your own account."],
  ["How is it different from the SEO report?", "The SEO report is about Google: speed, links, share tags and more. This one looks only at what helps an assistant open, understand and quote you."],
  ["Will this make ChatGPT recommend me?", "Nobody can promise that. It removes what stops assistants from reading you and shows which answers are missing. Reviews and mentions on other websites matter too."],
  ["You say ChatGPT may read my site. Can it still be blocked?", "Yes. We read your robots.txt and your pages. A firewall or bot protection can still turn a crawler away, and only its own settings show that."],
  ["Do I need llms.txt, llms-full.txt and facts.json?", "No, they are optional, and the big assistants don't promise to read them. We make them for you, but your score doesn't drop without them."],
] as const;

export default function AiReportPage() {
  const url = `${env.NEXT_PUBLIC_SITE_URL}/ai-report`;
  return (
    <>
      <JsonLd
        data={[
          { "@context": "https://schema.org", "@type": "WebApplication", name: "Launchevo AI report", description, url, applicationCategory: "BusinessApplication", operatingSystem: "Any" },
          { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
        ]}
      />
      <ReportTabs now="/ai-report" />
      <SeoBoard kind="ai">
        <DaySky />
        <div className={styles.scene}>
          <div>
            <span className={board.eyebrow}>AI report</span>
            <h1>What does AI know about you?</h1>
            <p>See if ChatGPT, Claude and Google AI can open, understand and quote your site.</p>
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
