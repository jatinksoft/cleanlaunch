import type { Metadata } from "next";
import Form from "next/form";
import { JsonLd } from "@/components/json-ld";
import { TOOL_GROUPS, TOOLS } from "@/lib/tools/registry";
import { env } from "@/lib/env";
import { Launchpad } from "./launchpad";
import { LiftOff, ToolList } from "./tool-list";
import { DaySky } from "@/components/day-sky";
import styles from "./tools-page.module.css";

export const metadata: Metadata = {
  title: "Free launch tools for makers",
  description: "Check your site, create the files it is missing and prepare your launch. Free tools for SEO, link previews, email records, robots.txt, llms.txt and more.",
  alternates: { canonical: "/tools" },
};

export default function ToolsPage() {
  const site = env.NEXT_PUBLIC_SITE_URL;
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Free launch tools",
          itemListElement: TOOLS.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, url: `${site}/tools/${t.slug}` })),
        }}
      />
      <header className={styles.hero}>
        <DaySky />
        <div className={styles.scene}>
          <div>
            <h1>Is your site ready to launch?</h1>
            <p>Get your score now. Log in, also free, for every fix.</p>
          </div>
          <Launchpad />
        </div>
        {/* The checker page reads ?q= and starts by itself; without JavaScript this is a plain GET form. */}
        <Form action="/tools/website-checker" className={styles.bar}>
          <span aria-hidden="true">https://</span>
          <input name="q" aria-label="Your website" placeholder="yourproduct.com" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={500} required />
          <button type="submit">Get my score</button>
        </Form>
      </header>

      {/* The website checker is the form above, so the lists hold the others. */}
      {Object.entries(TOOL_GROUPS).map(([key, group]) => (
        <section key={key} className={styles.stage} aria-labelledby={`stage-${key}`}>
          <header>
            <span className={styles.when} aria-hidden="true">T−{group.daysBefore}</span>
            <h2 id={`stage-${key}`}>{group.title}</h2>
            <p>{group.daysBefore === 1 ? "The day before" : `${group.daysBefore} days before`}</p>
          </header>
          <ToolList tools={TOOLS.filter((t) => t.group === key && t.slug !== "website-checker")} />
        </section>
      ))}
      <LiftOff />
    </>
  );
}
