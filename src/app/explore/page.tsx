import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLaunchesPage } from "@/lib/products";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { PageLd } from "@/components/json-ld";
import { ProductLogo } from "@/components/product-logo";
import { UpvoteButton } from "@/components/upvote-button";
import { EmptyState, ProductCard, ProductList } from "@/components/product-card";
import { ListSkeleton } from "@/components/skeleton";
import styles from "./explore.module.css";

export const metadata: Metadata = {
  title: "Explore",
  description: "Browse new startup launches as cards or a list.",
  alternates: { canonical: "/explore" },
};

const PAGE_SIZE = 12;
type View = "cards" | "list";

/** The shell and heading are static; only the launches depend on ?view= and ?page=, so they wait inside Suspense. */
export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <AppShell>
      <PageLd type="CollectionPage" path="/explore" name="Explore" description="Browse new startup launches as cards or a list." />
      <div className="page-head">
        <h1>Explore</h1>
        <p>Fresh launches from makers around the world. Switch between cards and a list.</p>
      </div>
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Launches searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

async function Launches({ searchParams }: { searchParams: PageProps<"/explore">["searchParams"] }) {
  const sp = await searchParams;
  const view: View = sp.view === "list" ? "list" : "cards";
  const raw = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const page = Number.isInteger(raw) && raw >= 1 ? Math.min(raw, 500) : 1;

  const { items, total } = await getLaunchesPage({ page, pageSize: PAGE_SIZE });
  if (items.length === 0 && page > 1) redirect(href(view, 1)); // page number past the end

  if (total === 0) {
    return (
      <EmptyState
        title="No launches yet"
        text="No products have launched yet. Check back soon, or launch yours!"
        action={<Link href="/submit" className="btn btn-primary">Launch a product</Link>}
      />
    );
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = first + items.length - 1;

  return (
    <>
      <div className={styles.bar}>
        <p className={styles.count}>Showing {first}–{last} of {total} launches</p>
        <div className="chip-row" role="group" aria-label="View">
          <Link href={href("cards", page)} prefetch={false} className="chip with-icon" aria-current={view === "cards" ? "page" : undefined}>
            <Icon name="layers" size={14} />Cards
          </Link>
          <Link href={href("list", page)} prefetch={false} className="chip with-icon" aria-current={view === "list" ? "page" : undefined}>
            <Icon name="menu" size={14} />List
          </Link>
        </div>
      </div>

      {view === "cards" ? (
        <div className={styles.grid}>
          {items.map((p) => (
            <article key={p.id} className={styles.card} style={{ "--hue": hueOf(p.name) } as React.CSSProperties} data-imp={p.id}>
              <div className={styles.bg} aria-hidden="true" />
              <div className={styles.content}>
                <ProductLogo name={p.name} src={p.logo_url} size={56} />
                {p.category && <span className={styles.cat}>{p.category.name}</span>}
                <h2><Link href={`/p/${p.slug}`} className={styles.link}>{p.name}</Link></h2>
                <p>{p.tagline}</p>
              </div>
              <div className={styles.foot}>
                <UpvoteButton productId={p.id} count={p.upvote_count} />
                <Link href={`/p/${p.slug}#comments-title`} className={styles.comments} aria-label={`${p.comment_count} comments`}>
                  <Icon name="message" size={16} />{p.comment_count}
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <ProductList>
          {items.map((p) => <ProductCard key={p.id} product={p} />)}
        </ProductList>
      )}

      {pages > 1 && <Pagination view={view} page={page} pages={pages} />}
    </>
  );
}

function Pagination({ view, page, pages }: { view: View; page: number; pages: number }) {
  return (
    <nav className={styles.pager} aria-label="Pagination">
      {page > 1
        ? <Link href={href(view, page - 1)} prefetch={false} rel="prev" className={styles.step}><Icon name="arrowLeft" size={14} />Prev</Link>
        : <span className={styles.step} aria-disabled="true"><Icon name="arrowLeft" size={14} />Prev</span>}
      {pageWindow(page, pages).map((n, i) =>
        n === "gap" ? <span key={`gap-${i}`} className={styles.gap} aria-hidden="true">…</span>
        : n === page ? <span key={n} className={styles.num} aria-current="page">{n}</span>
        : <Link key={n} href={href(view, n)} prefetch={false} className={styles.num} aria-label={`Page ${n}`}>{n}</Link>,
      )}
      {page < pages
        ? <Link href={href(view, page + 1)} prefetch={false} rel="next" className={styles.step}>Next<Icon name="arrowRight" size={14} /></Link>
        : <span className={styles.step} aria-disabled="true">Next<Icon name="arrowRight" size={14} /></span>}
    </nav>
  );
}

/** 1 … 4 5 6 … 20: first, last and the pages around the current one. */
function pageWindow(page: number, pages: number): (number | "gap")[] {
  const keep = [...new Set([1, page - 1, page, page + 1, pages].filter((n) => n >= 1 && n <= pages))].sort((a, b) => a - b);
  return keep.flatMap((n, i) => (i > 0 && n - keep[i - 1] > 1 ? ["gap" as const, n] : [n]));
}

/** Defaults (cards, page 1) stay out of the URL. */
function href(view: View, page: number) {
  const q = new URLSearchParams();
  if (view === "list") q.set("view", "list");
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `/explore?${s}` : "/explore";
}

function hueOf(name: string) {
  return [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
}