import { Suspense } from "react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getDirectories } from "@/lib/directories-data";
import { createClient } from "@/lib/supabase/server";
import { Icon } from "@/components/icon";
import { EmptyState } from "@/components/product-card";
import { ProductLogo } from "@/components/product-logo";
import { MyOrders } from "@/app/(browse)/directories/autosubmit/my-orders";
import ui from "@/components/console.module.css";
import { AddListing } from "./add-listing";
import { removeCustomBacklink } from "./actions";
import styles from "./backlinks.module.css";

// Per-visitor page: rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Directories & backlinks" };

type Row = {
  status: "submitted" | "live";
  listing_url: string | null;
  updated_at: string;
  product_id?: string | null;
  directories: { name: string; slug: string; url: string; dr: number | null; link_type?: "dofollow" | "nofollow" | "conditional" | null } | null;
};
type Custom = { id: string; site_name: string; listing_url: string; link_type: "dofollow" | "nofollow" | null; created_at: string; product_id?: string | null };
type Product = { id: string; slug: string; name: string; logo_url: string | null };

const LINK_LABEL = { dofollow: "Dofollow", nofollow: "Nofollow", conditional: "Conditional" } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" });

/**
 * Everything a maker has listed, per product (migration 0031): done-for-you order items, listings added here,
 * and their own checklist from the directory board (not tied to a product). Live dofollow rows are the backlinks that count.
 * One parallel round of reads; each falls back to the pre-0031 columns.
 */
export default async function BacklinksPage({ searchParams }: PageProps<"/dashboard/backlinks">) {
  const user = await requireUser("/dashboard/backlinks");
  const supabase = await createClient();
  const want = (await searchParams).product;
  const productSlug = typeof want === "string" ? want : undefined;

  const subs = async () => {
    const run = (cols: string) => supabase.from("directory_submissions").select(cols)
      .eq("user_id", user.id).order("status", { ascending: true }).order("updated_at", { ascending: false }).limit(1000);
    let res = await run("status, listing_url, updated_at, product_id, directories(name, slug, url, dr, link_type)");
    if (res.error?.code === "42703") res = await run("status, listing_url, updated_at, directories(name, slug, url, dr, link_type)"); // before 0031
    if (res.error?.code === "42703") res = await run("status, listing_url, updated_at, directories(name, slug, url, dr)"); // before 0025
    return (res.error ? [] : res.data ?? []) as unknown as Row[];
  };
  const customs = async () => {
    const res = await supabase.from("user_backlinks").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(500);
    return (res.error ? [] : res.data ?? []) as Custom[];
  };
  const [allRows, allCustom, productsRes, allDirs] = await Promise.all([
    subs(),
    customs(),
    supabase.from("products").select("id, slug, name, logo_url").eq("maker_id", user.id).neq("status", "rejected").order("created_at", { ascending: false }).limit(20),
    getDirectories().catch(() => []),
  ]);
  const products = (productsRes.data ?? []) as Product[];
  const byId = new Map(products.map((p) => [p.id, p]));
  const current = productSlug ? products.find((p) => p.slug === productSlug) : undefined;

  // A product tab shows that product's listings; "All" shows everything, the board checklist included.
  const rows = current ? allRows.filter((r) => r.product_id === current.id) : allRows;
  const custom = current ? allCustom.filter((c) => c.product_id === current.id) : allCustom;
  const count = (id: string) => allRows.filter((r) => r.product_id === id).length + allCustom.filter((c) => c.product_id === id).length;
  const directories = allDirs.map((d) => ({ slug: d.slug, name: d.name })).sort((a, b) => a.name.localeCompare(b.name));

  const live = rows.filter((r) => r.status === "live");
  const dofollow = live.filter((r) => r.directories?.link_type === "dofollow").length + custom.filter((c) => c.link_type === "dofollow").length;
  const tag = (id: string | null | undefined) => {
    if (current) return null;
    const p = id ? byId.get(id) : undefined;
    return p ? <span className={styles.for}>{p.name}</span> : <span className={styles.for} data-board>Board</span>;
  };

  return (
    <>
      <header className={ui.head}>
        <div>
          <h1>Directories &amp; backlinks</h1>
          <p>Every place your products are listed, and the links pointing back to them.</p>
        </div>
        <div className={styles.actions}>
          <Link href="/directories" className="btn btn-ghost btn-sm"><Icon name="satellite" size={16} />Directory board</Link>
          <Link href="/directories/autosubmit" className="btn btn-primary btn-sm"><Icon name="rocket" size={16} />We submit for you</Link>
        </div>
      </header>

      {(products.length > 1 || current) && (
        <nav className={styles.tabs} aria-label="Product">
          <Link href="/dashboard/backlinks" aria-current={!current ? "page" : undefined}>All <small>{allRows.length + allCustom.length}</small></Link>
          {products.map((p) => (
            <Link key={p.id} href={`/dashboard/backlinks?product=${p.slug}`} aria-current={current?.id === p.id ? "page" : undefined}>
              <ProductLogo name={p.name} src={p.logo_url} size={18} />
              <span className="ugc">{p.name}</span>
              <small>{count(p.id)}</small>
            </Link>
          ))}
        </nav>
      )}

      <dl className={styles.stats}>
        <div><dt>Tracked</dt><dd>{rows.length + custom.length}</dd></div>
        <div><dt>Waiting review</dt><dd>{rows.length - live.length}</dd></div>
        <div><dt>Live listings</dt><dd>{live.length + custom.length}</dd></div>
        <div><dt>Dofollow backlinks</dt><dd>{dofollow}</dd></div>
      </dl>

      <Suspense fallback={null}>
        <MyOrders productId={current?.id} />
      </Suspense>

      <section className={styles.section} aria-labelledby="mine">
        <h2 id="mine">{current ? <>Listings for <span className="ugc">{current.name}</span></> : "Your listings"}</h2>
        <AddListing key={current?.id ?? "all"} directories={directories} products={products.map((p) => ({ id: p.id, name: p.name }))} productId={current?.id} />
        {rows.length === 0 && custom.length === 0 ? (
          <EmptyState
            icon="link"
            title="Nothing listed yet"
            text="Order done-for-you submissions, add a listing you already have, or track directories on the board. Each one shows up here with its link once it goes live."
            action={<Link href="/directories" className="btn btn-primary">Open the directory board</Link>}
          />
        ) : (
          <ul className={styles.list}>
            {rows.map((r, i) => {
              const d = r.directories;
              const type = d?.link_type ?? null;
              return (
                <li key={`${d?.slug ?? i}-${r.product_id ?? "board"}`} data-status={r.status}>
                  <span className={styles.lamp} aria-hidden="true" />
                  <div className={styles.name}>
                    <strong>{d?.name ?? "Removed directory"} {tag(r.product_id)}</strong>
                    <small>
                      {r.status === "live" ? "Live" : "Submitted, waiting review"}
                      {d?.dr != null && ` · DR ${d.dr}`}
                      {` · ${day(r.updated_at)}`}
                    </small>
                  </div>
                  {type && <span className={styles.type} data-type={type}>{LINK_LABEL[type]}</span>}
                  {r.listing_url
                    ? <a href={r.listing_url} target="_blank" rel="noopener nofollow ugc" className={styles.open}>View listing <Icon name="external" size={12} /></a>
                    : d && <a href={d.url} target="_blank" rel="noopener nofollow" className={styles.open} data-muted>Site <Icon name="external" size={12} /></a>}
                </li>
              );
            })}
            {custom.map((c) => (
              <li key={c.id} data-status="live">
                <span className={styles.lamp} aria-hidden="true" />
                <div className={styles.name}>
                  <strong><span className="ugc">{c.site_name}</span> {tag(c.product_id)}</strong>
                  <small>Live · added by you · {day(c.created_at)}</small>
                </div>
                {c.link_type && <span className={styles.type} data-type={c.link_type}>{LINK_LABEL[c.link_type]}</span>}
                <span className={styles.actions}>
                  <a href={c.listing_url} target="_blank" rel="noopener nofollow ugc" className={styles.open}>View listing <Icon name="external" size={12} /></a>
                  <form action={removeCustomBacklink.bind(null, c.id)}><ConfirmSubmit className={styles.remove} label={`Remove ${c.site_name}`} message={`Remove ${c.site_name} from your backlinks?`}><Icon name="x" size={14} /></ConfirmSubmit></form>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
