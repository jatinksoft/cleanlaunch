import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "@/lib/auth";
import { getLaunches, getUpvotedIds } from "@/lib/products";
import { ProductLogo } from "@/components/product-logo";
import { UpvoteButton } from "@/components/upvote-button";
import { EmptyState } from "@/components/product-card";
import styles from "./explore.module.css";
import { Icon } from "@/components/icon";

export const metadata: Metadata = {
  title: "Explore",
  description: "Swipe through new startup launches, one product at a time.",
  alternates: { canonical: "/explore" },
};

export default async function ExplorePage() {
  const [user, products] = await Promise.all([getUser(), getLaunches({ limit: 40 })]);
  const upvoted = await getUpvotedIds(user?.id, products.map((p) => p.id));

  if (products.length === 0) {
    return (
      <div className="container page">
        <EmptyState
          title="The feed is empty"
          text="No products have launched yet. Check back soon, or launch yours!"
          action={<Link href="/submit" className="btn btn-primary">Launch a product</Link>}
        />
      </div>
    );
  }

  return (
    // Pure CSS scroll-snap feed: no JS, no library, works with touch, wheel and keyboard.
    <div className={styles.feed} tabIndex={0} aria-label="Product feed. Scroll to see the next product.">
      {products.map((p, i) => (
        <section key={p.id} className={styles.slide} aria-label={`${p.name}, ${i + 1} of ${products.length}`}>
          <div className={styles.card} style={{ "--hue": hueOf(p.name) } as React.CSSProperties}>
            <div className={styles.bg} aria-hidden="true" />
            <div className={styles.content}>
              <ProductLogo name={p.name} src={p.logo_url} size={96} />
              {p.category && <span className={styles.cat}>{p.category.name}</span>}
              <h2>{p.name}</h2>
              <p>{p.tagline}</p>
              <div className={styles.cta}>
                <Link href={`/p/${p.slug}`} className="btn btn-primary">View product</Link>
              </div>
            </div>
            <div className={styles.rail}>
              <UpvoteButton productId={p.id} count={p.upvote_count} upvoted={upvoted.has(p.id)} isAuthed={!!user} size="lg" />
              <Link href={`/p/${p.slug}#comments-title`} className={styles.railBtn} aria-label={`${p.comment_count} comments`}>
                <Icon name="message" size={20} /><span>{p.comment_count}</span>
              </Link>
            </div>
          </div>
          {i === 0 && <p className={styles.hint} aria-hidden="true">Scroll for more ↓</p>}
        </section>
      ))}
    </div>
  );
}

function hueOf(name: string) {
  return [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
}
