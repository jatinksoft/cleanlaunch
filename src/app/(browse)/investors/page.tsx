import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { JsonLd } from "@/components/json-ld";
import { env } from "@/lib/env";
import { INVESTORS, REGIONS } from "@/lib/investors-data";
import { InvestorBoard } from "./board";
import { InvestorLogo } from "./investor-logo";
import styles from "./investors.module.css";

export const metadata: Metadata = {
  title: `${INVESTORS.length} investors who back first-time founders`,
  description: "Pre-seed and seed VCs, accelerators and solo GPs that write first checks to first-time founders. Filter by region, stage and type, with check sizes, sector focus and the partner to contact.",
  alternates: { canonical: "/investors" },
};

/** Static page: the list ships with the build, filtering happens in the browser. */
/** Well-known names for the hero's logo wall. */
const WALL = ["y-combinator", "a16z-speedrun", "techstars", "antler", "seedcamp", "500-global", "first-round-capital", "nfx", "precursor-ventures", "hustle-fund", "entrepreneur-first", "surge"];

export default function InvestorsPage() {
  const site = env.NEXT_PUBLIC_SITE_URL;
  const firstCheck = INVESTORS.filter((i) => i.signal === "F").length;
  const programmes = INVESTORS.filter((i) => i.signal === "B" || i.signal === "P").length;

  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "ItemList", name: "Investors who back first-time founders", url: `${site}/investors`, numberOfItems: INVESTORS.length, itemListElement: INVESTORS.map((i, n) => ({ "@type": "ListItem", position: n + 1, name: i.name })) }} />
      <header className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.kicker}><Icon name="wallet" size={14} />Fundraising · first check</p>
          <h1>{INVESTORS.length} investors who back first-time founders</h1>
          <p>Funds and accelerators that write the first check. Check size, focus and who to contact.</p>
          <dl className={styles.heroStats}>
            <div><dt>Investors</dt><dd>{INVESTORS.length}</dd></div>
            <div><dt>First checks</dt><dd>{firstCheck}</dd></div>
            <div><dt>Programmes</dt><dd>{programmes}</dd></div>
            <div><dt>Regions</dt><dd>{REGIONS.length}</dd></div>
          </dl>
          <div className={styles.wallRow}>
            <ul className={styles.wall} aria-label="Some of the investors on the list">
              {WALL.map((slug) => {
                const inv = INVESTORS.find((x) => x.slug === slug);
                return inv ? <li key={slug} title={inv.name}><InvestorLogo slug={inv.slug} name={inv.name} size={32} /></li> : null;
              })}
            </ul>
            <span>YC, Techstars, Antler, Seedcamp and {INVESTORS.length - 4}+ more</span>
          </div>
        </div>
      </header>

      <InvestorBoard />

      <aside className={styles.tips} aria-labelledby="tips-title">
        <h2 id="tips-title"><Icon name="lightbulb" size={18} />Before you reach out</h2>
        <ol>
          <li><b>Match the check.</b> Ask for what they usually write. A $25K fund won&apos;t lead your $2M round.</li>
          <li><b>Match the sector.</b> A focused fund that knows your market beats ten generalists.</li>
          <li><b>Get a warm intro.</b> A portfolio founder is the best way in. A short, specific cold note is the next best.</li>
          <li><b>Show traction.</b> Launch on <Link href="/submit">Launchevo</Link> first and link your upvotes, users and listings.</li>
        </ol>
      </aside>

      <p className={styles.credit}>
        List curated by Max Pog &amp; <a href="https://vcconf.com" target="_blank" rel="noopener">VCconf.com</a> (Dec 2026). Check sizes marked &ldquo;est.&rdquo; are estimates, so confirm on each fund&apos;s site before you pitch.
      </p>
    </>
  );
}
