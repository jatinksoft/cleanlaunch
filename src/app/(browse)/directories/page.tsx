import { Suspense } from "react";
import { BrandIcon } from "@/components/brand-mark";
import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { JsonLd } from "@/components/json-ld";
import { COST_LABEL, DIRECTORY_GROUPS, LINK_LABEL, type Directory } from "@/lib/directories";
import { getDirectories } from "@/lib/directories-data";
import { getDirectoryPlans } from "@/lib/directory-service-data";
import { formatMoney } from "@/lib/format";
import { CURRENCY } from "@/lib/pricing";
import { env } from "@/lib/env";
import { Board } from "./board";
import { DirIcon } from "./dir-icon";
import { LaunchKit } from "./kit";
import { Radar } from "./radar";
import { DaySky } from "@/components/day-sky";
import styles from "./directories.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const count = (await getDirectories()).length;
  return {
    title: "Startup directories to submit your product to",
    description: `${count || "Dozens of"} launch platforms, software directories, AI directories and communities to list your product on. Filter by price, link type and DR, and track your submissions for free.`,
    alternates: { canonical: "/directories" },
  };
}

/** The best first picks: free, then dofollow and high DR when an admin has recorded them. */
function startHere(all: Directory[]) {
  const strict = all.filter((d) => d.cost === "free" && d.link_type === "dofollow" && (d.dr ?? 0) >= 50);
  if (strict.length >= 3) return { title: "Start here: free, dofollow, DR 50+", list: strict.sort((a, b) => (b.dr ?? 0) - (a.dr ?? 0)).slice(0, 6) };
  const free = all.filter((d) => d.cost === "free").sort((a, b) => (b.dr ?? -1) - (a.dr ?? -1));
  return { title: "Start here: free to submit", list: free.slice(0, 6) };
}

export default async function DirectoriesPage() {
  const all = await getDirectories();
  const site = env.NEXT_PUBLIC_SITE_URL;
  const free = all.filter((d) => d.cost === "free").length;
  const dofollow = all.filter((d) => d.link_type === "dofollow").length;
  const rated = all.filter((d) => d.dr != null).length;
  const picks = startHere(all);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Startup directories",
          url: `${site}/directories`,
          itemListElement: all.map((d, i) => ({ "@type": "ListItem", position: i + 1, name: d.name, url: `${site}/directories/${d.slug}` })),
        }}
      />

      <header className={styles.hero}>
        <DaySky />
        <div className={styles.heroText}>
          <p className={styles.heroKicker}><span className={styles.live} aria-hidden="true" />Control tower · after launch day</p>
          <h1>Keep the launch going</h1>
          <p>Every place worth listing your product, on one radar. Pick a flight, submit, and mark it when it lands.</p>
          <dl className={styles.heroStats}>
            <div><dt>Directories</dt><dd>{all.length}</dd></div>
            <div><dt>Free to submit</dt><dd>{free}</dd></div>
            {dofollow > 0 ? <div><dt>Dofollow</dt><dd>{dofollow}</dd></div> : <div><dt>Types</dt><dd>{Object.keys(DIRECTORY_GROUPS).length}</dd></div>}
          </dl>
          <div className={styles.heroCta}>
            <a href="#board-title" className={styles.heroPrimary}>Open the board <Icon name="arrowRight" size={16} /></a>
            <Link href="/submit" className={styles.heroGhost}>Launch on Launchevo first</Link>
          </div>
        </div>
        <figure className={styles.radarWrap}>
          <Radar directories={all} />
          <figcaption>
            <span><i data-cost="free" />Free</span>
            <span><i data-cost="freemium" />Free + paid</span>
            <span><i data-cost="paid" />Paid</span>
            <span className={styles.radarNote}>{rated ? "Closer to the centre = higher DR" : "One blip per directory"}</span>
          </figcaption>
        </figure>
      </header>

      {picks.list.length > 0 && (
        <section className={styles.picks} aria-labelledby="picks-title">
          <header>
            <h2 id="picks-title">{picks.title}</h2>
            <span>{picks.list.length} to begin with</span>
          </header>
          <ul>
            {picks.list.map((d) => (
              <li key={d.slug}>
                <Link href={`/directories/${d.slug}`}>
                  <DirIcon slug={d.slug} code={d.code} />
                  <span>
                    <strong>{d.name}</strong>
                    <small>{DIRECTORY_GROUPS[d.category]} · {COST_LABEL[d.cost]}{d.link_type ? ` · ${LINK_LABEL[d.link_type]}` : ""}</small>
                  </span>
                  {d.dr != null && <em className={styles.drPill}>{d.dr}</em>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Suspense fallback={null}>
        <ServiceTeaser />
      </Suspense>

      <LaunchKit />
      <Board directories={all} />

      <aside className={styles.home}>
        <span aria-hidden="true"><BrandIcon size={40} /></span>
        <div>
          <h2>Start here</h2>
          <p>Put your product on this week&apos;s Launchevo board first.</p>
        </div>
        <Link href="/submit" className="btn">Launch it <Icon name="arrowRight" size={16} /></Link>
      </aside>
      <p className={styles.small}>Prices, link types and rules change often. Check each site before you pay for a listing.</p>
    </>
  );
}

/**
 * Link to the paid service, only while a package is on sale. Streamed in its own Suspense boundary so the page
 * shell never waits on it (plans are short-lived in cache until migration 0026 runs).
 */
async function ServiceTeaser() {
  const plans = await getDirectoryPlans();
  if (!plans.length) return null;
  const from = Math.min(...plans.map((p) => p.price_cents));
  return (
    <Link href="/directories/autosubmit" className={styles.service}>
      <span className={styles.serviceIcon}><Icon name="rocket" size={18} /></span>
      <span><strong>No time for forms? We submit for you.</strong><small>Done by hand, tracked here. From {formatMoney(from, CURRENCY)}, paid once.</small></span>
      <Icon name="arrowRight" size={16} />
    </Link>
  );
}
