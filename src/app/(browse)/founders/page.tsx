import type { Metadata } from "next";
import Link from "next/link";
import { DaySky } from "@/components/day-sky";
import { JsonLd } from "@/components/json-ld";
import { MakerAvatar } from "@/components/maker-avatar";
import { EmptyState } from "@/components/product-card";
import { env } from "@/lib/env";
import { getFounders } from "@/lib/founders";
import hero from "../tools/tools-page.module.css";
import { FounderBoard } from "./board";
import styles from "./founders.module.css";

export const metadata: Metadata = {
  title: "Meet the founders",
  description: "The people behind the products on Launchevo. See who built what, what they launched and where to follow them.",
  alternates: { canonical: "/founders" },
};

export default async function FoundersPage() {
  const founders = await getFounders();
  const site = env.NEXT_PUBLIC_SITE_URL;
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org", "@type": "ItemList", name: "Founders on Launchevo", url: `${site}/founders`, numberOfItems: founders.length,
          itemListElement: founders.slice(0, 100).map((f, i) => ({ "@type": "ListItem", position: i + 1, name: f.name, url: `${site}/u/${f.username}` })),
        }}
      />
      <header className={hero.hero}>
        <DaySky />
        <div className={styles.intro}>
          <h1>Meet the founders</h1>
          <p>The people behind the products on Launchevo.</p>
          {founders.length > 2 && <div className={styles.faces} aria-hidden="true">{founders.slice(0, 8).map((f) => <MakerAvatar key={f.username} name={f.name} src={f.avatar} size={40} />)}</div>}
        </div>
      </header>
      {founders.length ? <FounderBoard founders={founders} /> : (
        <EmptyState icon="users" title="No founders yet" text="Launch a product and you are the first one here." action={<Link href="/submit" className="btn btn-primary">Launch your product</Link>} />
      )}
    </>
  );
}
