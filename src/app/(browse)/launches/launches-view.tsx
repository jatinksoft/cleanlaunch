import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { TAGS } from "@/lib/cache-tags";
import { getCategories, getLaunches } from "@/lib/products";
import { EmptyState, ProductCard, ProductList } from "@/components/product-card";

/** All launches, or one category's, ranked. Cached for every visitor; upvotes and approvals refresh it via the board tag. */
export async function LaunchesView({ category }: { category?: string }) {
  "use cache";
  cacheTag(TAGS.board, TAGS.catalog);
  cacheLife("board");
  const [categories, products] = await Promise.all([getCategories(), getLaunches({ categorySlug: category, limit: 50 })]);
  const active = categories.find((c) => c.slug === category);

  return (
    <>
      <header className="page-head">
        <h1>{active ? `${active.name} launches` : "All launches"}</h1>
        <p className="muted">Fresh products from makers around the world, ranked by upvotes.</p>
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
          action={<Link href="/submit" className="btn btn-primary">Launch yours</Link>}
        />
      )}
    </>
  );
}
