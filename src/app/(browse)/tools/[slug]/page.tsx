import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { JsonLd } from "@/components/json-ld";
import { PageSkeleton } from "@/components/skeleton";
import { ToolRunner } from "@/components/tools/tool-runner";
import { env } from "@/lib/env";
import { pageOpenGraph } from "@/lib/seo";
import { getSiteSettings } from "@/lib/site-settings";
import { isLocked, isPaidTool } from "@/lib/tools/paid";
import { getTool, relatedTools, TOOLS } from "@/lib/tools/registry";
import { LiftOff, ToolList } from "../tool-list";
import styles from "../tools-page.module.css";

export const generateStaticParams = () => TOOLS.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: PageProps<"/tools/[slug]">): Promise<Metadata> {
  const tool = getTool((await params).slug);
  if (!tool) return { title: "Not found", robots: { index: false } };
  return { ...tool.seo, alternates: { canonical: `/tools/${tool.slug}` }, openGraph: pageOpenGraph(`/tools/${tool.slug}`, { title: tool.seo.title, description: tool.seo.description }) };
}

/** The param is read inside <Suspense>, like the category pages: one prefetched shell serves every tool. */
export default function ToolPage({ params }: PageProps<"/tools/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton inShell tiles={0} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/tools/[slug]">["params"] }) {
  const tool = getTool((await params).slug);
  if (!tool) notFound();
  const locked = isPaidTool(tool.slug) && isLocked((await getSiteSettings()).paidTools.filter(isPaidTool), tool.slug);
  const site = env.NEXT_PUBLIC_SITE_URL;
  const url = `${site}/tools/${tool.slug}`;

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: tool.name,
            description: tool.seo.description,
            url,
            applicationCategory: "BusinessApplication",
            operatingSystem: "Any",
            // A tool that is switched to paid must not tell search engines it is free.
            ...(locked ? {} : { offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }),
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Free tools", item: `${site}/tools` },
              { "@type": "ListItem", position: 2, name: tool.name, item: url },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: tool.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
          },
        ]}
      />

      <header className={styles.head}>
        <Link href="/tools" className={styles.back}><Icon name="arrowLeft" size={14} />All tools</Link>
        <h1 className={styles.toolName}>{tool.name}</h1>
        <p>{tool.summary}</p>
      </header>

      <div className={styles.toolBox}><div className={styles.tool}><ToolRunner key={tool.slug} slug={tool.slug} /></div></div>

      <section className={styles.faq} aria-labelledby="tool-faq">
        <h2 id="tool-faq">Good to know</h2>
        {tool.faq.map(([q, a]) => (
          <details key={q}>
            <summary>{q}<Icon name="plus" size={16} /></summary>
            <p className="muted">{a}</p>
          </details>
        ))}
      </section>

      <section className={styles.stage} aria-labelledby="tool-related">
        <h2 id="tool-related">Use next</h2>
        <ToolList tools={relatedTools(tool)} />
      </section>
      <LiftOff />
    </>
  );
}
