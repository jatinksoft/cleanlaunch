import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "@/lib/auth";
import { getCategories, getLaunches, getUpvotedIds } from "@/lib/products";
import { EmptyState, ProductCard, ProductList } from "@/components/product-card";
import { AppShell } from "@/components/app-shell";

export const metadata: Metadata = {
  title: "Launches",
  description: "Browse the latest startup launches, ranked by the community.",
  alternates: { canonical: "/launches" },
};

export default async function LaunchesPage({ searchParams }: PageProps<"/launches">) {
  const sp = await searchParams;
  const category = typeof sp.category === "string" ? sp.category : undefined;

  const [user, categories, products] = await Promise.all([
    getUser(),
    getCategories(),
    getLaunches({ categorySlug: category, limit: 50 }),
  ]);
  const upvoted = await getUpvotedIds(user?.id, products.map((p) => p.id));
  const active = categories.find((c) => c.slug === category);

  return (
    <AppShell>
      <header className="page-head">
        <h1>{active ? `${active.name} launches` : "All launches"}</h1>
        <p className="muted">Fresh products from makers around the world, ranked by upvotes.</p>
      </header>

      <nav className="chip-row" aria-label="Categories">
        <Link href="/launches" className="chip" aria-current={!category ? "page" : undefined}>All</Link>
        {categories.map((c) => (
          <Link
            key={c.id}
            href={`/launches?category=${c.slug}`}
            className="chip"
            aria-current={c.slug === category ? "page" : undefined}
          >
            {c.name}
          </Link>
        ))}
      </nav>

      {products.length > 0 ? (
        <ProductList>
          {products.map((p, i) => (
            <ProductCard key={p.id} product={p} rank={i + 1} upvoted={upvoted.has(p.id)} isAuthed={!!user} />
          ))}
        </ProductList>
      ) : (
        <EmptyState
          title="Nothing here yet"
          text={active ? `No ${active.name} products have launched yet.` : "No products have launched yet."}
          action={<Link href="/submit" className="btn btn-primary">Launch yours</Link>}
        />
      )}
    </AppShell>
  );
}
