import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getDirectoryPlans } from "@/lib/directory-service-data";
import { getDirectories } from "@/lib/directories-data";
import { DaySky } from "@/components/day-sky";
import { Icon } from "@/components/icon";
import { OrderForm } from "./order-form";
import { MyOrders } from "./my-orders";
import { PageLd } from "@/components/json-ld";
import styles from "./autosubmit.module.css";

export const metadata: Metadata = {
  title: "We submit for you: done-for-you directory submissions",
  description: "Pick a package and we submit your product to the best startup directories by hand, then report every listing as it goes live.",
  alternates: { canonical: "/directories/autosubmit" },
};

const STEPS: [string, string][] = [
  ["Pick your package", "How many directories, and how fast."],
  ["Send your brief", "Name, link, tagline and description, once."],
  ["We do it by hand", "Directories, social profiles and backlinks. Real people, no bots or spam."],
  ["Watch them land", "Live listings appear here and on your directory board."],
];

export default function AutosubmitPage() {

  return (
    <>
      <PageLd path="/directories/autosubmit" name="Done-for-you directory submissions" description="Pick a package and we submit your product to the best startup directories by hand, then report every listing as it goes live." parents={[["Directories", "/directories"]]} />
      <header className={styles.hero}>
        <DaySky />
        <p className={styles.kicker}><Icon name="rocket" size={14} />Done for you · Directories</p>
        <h1>We submit. You keep building.</h1>
        <p className={styles.lede}>
          Listing a product on dozens of directories takes days of forms. Send us your brief once and we do it by hand, for a one-time price.
        </p>
        <ol className={styles.steps}>
          {STEPS.map(([t, d], i) => (
            <li key={t}><b>{i + 1}</b><span><strong>{t}</strong><small>{d}</small></span></li>
          ))}
        </ol>
      </header>

      <section className={styles.section} aria-labelledby="order-title" id="order">
        <h2 id="order-title">Packages</h2>
        <Suspense fallback={<div className={styles.loading} aria-hidden="true" />}>
          <Plans />
        </Suspense>
      </section>

      <Suspense fallback={null}>
        <MyOrders />
      </Suspense>

      <p className={styles.back}><Link href="/directories"><Icon name="arrowLeft" size={14} />Prefer doing it yourself? Use the free board</Link></p>
    </>
  );
}

/** Packages on sale. Streamed so the page shell never waits on them. */
async function Plans() {
  // Both cached: the packages and the directory list the picker previews (in the admin's order).
  const [plans, dirs] = await Promise.all([getDirectoryPlans(), getDirectories().catch(() => [])]);
  if (!plans.length) {
    return (
      <p className={styles.closed}>
        <Icon name="pause" size={16} />Done-for-you submissions aren&apos;t open right now. Meanwhile, the <Link href="/directories">free directory board</Link> lists every site with tips.
      </p>
    );
  }
  const pool = dirs.map((d) => ({ slug: d.slug, code: d.code, name: d.name, category: d.category, dr: d.dr, link_type: d.link_type ?? null }));
  return <OrderForm plans={plans} pool={pool} />;
}
