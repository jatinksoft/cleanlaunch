import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { TAGS } from "@/lib/cache-tags";
import { getCategories, getLaunches } from "@/lib/products";
import { EmptyState, ProductCard, ProductList } from "@/components/product-card";
import { ProductLogo } from "@/components/product-logo";
import { PageLd } from "@/components/json-ld";
import { DaySky } from "@/components/day-sky";
import type { ProductCardData } from "@/lib/types";
import styles from "./launches.module.css";

/** All launches, or one category's, ranked. Cached for every visitor; upvotes and approvals refresh it via the board tag. */
export async function LaunchesView({ category }: { category?: string }) {
  "use cache";
  cacheTag(TAGS.board, TAGS.catalog);
  cacheLife("board");
  const [categories, products] = await Promise.all([getCategories(), getLaunches({ categorySlug: category, limit: 50 })]);
  const active = categories.find((c) => c.slug === category);

  return (
    <>
      {/* The full list names the home page as its main address, so only categories describe themselves. */}
      {active && (
        <PageLd
          type="CollectionPage" path={`/launches/${active.slug}`} name={`${active.name} launches`} description={`New ${active.name} products launched on Launchevo, ranked by the community.`}
          items={products.slice(0, 10).map((p) => ({ name: p.name, path: `/p/${p.slug}` }))}
        />
      )}
      <header className={styles.head}>
        <DaySky />
        <div className={styles.intro}>
          <p className={styles.kicker}>{active ? `Category · ${active.name}` : "Launch archive · every mission"}</p>
          <h1>{active ? `${active.name} launches` : "All launches"}</h1>
          <p className={styles.lede}>Fresh products from makers around the world. Premium launches first, then ranked by upvotes.</p>
          {products.length > 0 && <Mix products={products} filtered={Boolean(active)} />}
          <div className={styles.cta}>
            <Link href="/submit" className={styles.primary}>Launch yours</Link>
            <Link href="/week" className={styles.ghost}>See this week&apos;s live board</Link>
          </div>
        </div>
        {products.length >= 3 && <Podium products={products} />}
      </header>

      <nav className="chip-row" aria-label="Categories">
        <Link href="/launches" className="chip" aria-current={!category ? "page" : undefined}>All</Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/launches/${c.slug}`} className="chip" aria-current={c.slug === category ? "page" : undefined}>
            {c.name}
          </Link>
        ))}
      </nav>

      {products.length > 0 ? (
        <ProductList>
          {products.map((p, i) => <ProductCard key={p.id} product={p} rank={i + 1} />)}
        </ProductList>
      ) : (
        <EmptyState
          title="Nothing here yet"
          text={active ? `No ${active.name} products have launched yet.` : "No products have launched yet."}
          action={<Link href="/submit" className={styles.primary}>Launch yours</Link>}
        />
      )}
    </>
  );
}

const MIX_SLOTS = 5;

/** Category share of the launches on screen, as one segmented bar (or upvote stats inside a category). */
function Mix({ products, filtered }: { products: ProductCardData[]; filtered: boolean }) {
  const votes = products.reduce((n, p) => n + p.upvote_count, 0);
  const counts = new Map<string, { name: string; n: number }>();
  for (const p of products) {
    const key = p.category?.slug ?? "other";
    const c = counts.get(key) ?? { name: p.category?.name ?? "Other", n: 0 };
    c.n += 1;
    counts.set(key, c);
  }
  const sorted = [...counts.values()].sort((a, b) => b.n - a.n);
  const mix = sorted.slice(0, MIX_SLOTS);
  const rest = sorted.slice(MIX_SLOTS).reduce((n, c) => n + c.n, 0);
  if (rest) mix.push({ name: "More", n: rest });

  return (
    <div className={styles.mix}>
      <dl className={styles.stats}>
        <div><dt>Launches</dt><dd>{products.length}</dd></div>
        <div><dt>Upvotes</dt><dd>{votes.toLocaleString("en")}</dd></div>
        {!filtered && <div><dt>Categories</dt><dd>{counts.size}</dd></div>}
      </dl>
      {!filtered && mix.length > 1 && (
        <>
          <div className={styles.bar} aria-hidden>
            {mix.map((c, i) => <i key={c.name} data-i={i} style={{ flexGrow: c.n }} />)}
          </div>
          <ul className={styles.legend} aria-label="Launches by category">
            {mix.map((c, i) => <li key={c.name} data-i={i}>{c.name} <span>{Math.round((100 * c.n) / products.length)}%</span></li>)}
          </ul>
        </>
      )}
    </div>
  );
}

/** The three most upvoted launches in view, on a small podium (2 · 1 · 3). */
function Podium({ products }: { products: ProductCardData[] }) {
  const top = [...products].sort((a, b) => b.upvote_count - a.upvote_count).slice(0, 3);
  const order = [top[1], top[0], top[2]];
  return (
    <figure className={styles.fame}>
    <ol className={styles.podium} aria-label="Most upvoted">
      {order.map((p) => {
        const place = top.indexOf(p) + 1;
        return (
          <li key={p.id} data-place={place}>
            <Link href={`/p/${p.slug}`} title={p.name}>
              <ProductLogo name={p.name} src={p.logo_url} size={place === 1 ? 52 : 40} />
              <span className={`${styles.name} ugc`}>{p.name}</span>
              <span className={styles.step}><b>{place}</b><small>▲ {p.upvote_count}</small></span>
            </Link>
          </li>
        );
      })}
    </ol>
    <figcaption>Most upvoted</figcaption>
    </figure>
  );
}
