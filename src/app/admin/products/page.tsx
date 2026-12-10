import Link from "next/link";
import { getAdminProducts } from "@/lib/admin";
import { timeAgo } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/types";
import { setProductFlag } from "../actions";
import { ProductLogo } from "@/components/product-logo";
import styles from "@/components/console.module.css";
import { Icon } from "@/components/icon";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "All products" };

const FILTERS = [
  ["", "All"],
  ["pending", "In review"],
  ["changes_requested", "Changes requested"],
  ["approved", "Live"],
  ["awaiting_plan", "Needs a plan"],
  ["featured", "Featured"],
  ["rejected", "Rejected"],
  ["draft", "Draft"],
] as const;

export default async function AdminProductsPage({ searchParams }: PageProps<"/admin/products">) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const q = typeof sp.q === "string" ? sp.q : "";
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const { rows, total, pageSize } = await getAdminProducts({ status, q, page });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const qs = (n: number) => `?${new URLSearchParams({ ...(status && { status }), ...(q && { q }), page: String(n) })}`;

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>All products</h1>
          <p>{total} product{total === 1 ? "" : "s"}{status ? ` · ${FILTERS.find(([k]) => k === status)?.[1]}` : ""}</p>
        </div>
      </header>

      <div className={styles.filters}>
        <nav className="chip-row" aria-label="Filter by status">
          {FILTERS.map(([key, label]) => (
            <Link key={key} href={key ? `?status=${key}` : "?"} className="chip" aria-current={status === key ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <form role="search">
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" type="search" className="input" placeholder="Search name or tagline…" defaultValue={q} aria-label="Search products" />
        </form>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Product</th><th>Status</th><th>Maker</th>
              <th className={styles.num}>Upvotes</th><th className={styles.num}>Views</th><th className={styles.num}>Clicks</th>
              <th>Created</th><th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className={styles.cellProduct}>
                    <ProductLogo name={p.name} src={p.logo_url} size={36} />
                    <div>
                      <Link href={p.status === "pending" ? `/admin/review/${p.id}` : `/p/${p.slug}`}>
                        <strong className="with-icon ugc">{p.featured && <Icon name="star" size={14} style={{ color: "#d4a017" }} />}{p.name}</strong>
                      </Link>
                      <span>{p.tagline}</span>
                    </div>
                  </div>
                </td>
                <td><span className="badge" data-status={p.status}>{STATUS_LABEL[p.status]}</span></td>
                <td className="muted">{p.maker?.full_name ?? "—"}</td>
                <td className={styles.num}>{p.upvote_count}</td>
                <td className={styles.num}>{p.view_count}</td>
                <td className={styles.num}>{p.click_count}</td>
                <td className="muted" style={{ whiteSpace: "nowrap" }}>{timeAgo(p.created_at)}</td>
                <td>
                  <form action={setProductFlag} className={styles.rowActions}>
                    <input type="hidden" name="id" value={p.id} />
                    {p.status === "pending" && <Link href={`/admin/review/${p.id}`} className="btn btn-primary btn-sm">Review</Link>}
                    {p.status === "approved" && (
                      <>
                        <button name="op" value={p.featured ? "unfeature" : "feature"} className="btn btn-ghost btn-sm">
                          {p.featured ? "Unfeature" : "Feature"}
                        </button>
                        <button name="op" value="unpublish" className="btn btn-danger btn-sm">Unpublish</button>
                      </>
                    )}
                    {p.status === "awaiting_plan" && (
                      <button name="op" value="restore" className="btn btn-ghost btn-sm" title="Publish without a plan">Publish free</button>
                    )}
                    {(p.status === "rejected" || p.status === "changes_requested") && (
                      <button name="op" value="restore" className="btn btn-ghost btn-sm">Publish</button>
                    )}
                  </form>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="muted" style={{ textAlign: "center", padding: "var(--space-8)" }}>No products match.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className={styles.pager}>
          <span>Page {page} of {pages}</span>
          <div style={{ display: "flex", gap: "var(--space-2)" }}>
            {page > 1 && <Link href={qs(page - 1)} className="btn btn-ghost btn-sm">← Prev</Link>}
            {page < pages && <Link href={qs(page + 1)} className="btn btn-ghost btn-sm">Next →</Link>}
          </div>
        </div>
      )}
    </>
  );
}
