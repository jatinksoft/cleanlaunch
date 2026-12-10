import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getMakerProducts } from "@/lib/dashboard";
import { timeAgo } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/types";
import { ProductLogo } from "@/components/product-logo";
import { EmptyState } from "@/components/product-card";
import styles from "@/components/console.module.css";
import { Icon } from "@/components/icon";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "My products" };

export default async function MyProductsPage() {
  const user = await requireUser("/dashboard/products");
  const products = await getMakerProducts(user.id);

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>My products</h1>
          <p>Status, review feedback and performance for everything you&apos;ve submitted.</p>
        </div>
        <Link href="/submit" className="btn btn-primary"><Icon name="plus" size={16} />New launch</Link>
      </header>

      {products.length === 0 ? (
        <EmptyState
          title="No products yet"
          text="Launch your first product to start getting upvotes and feedback."
          action={<Link href="/submit" className="btn btn-primary">Launch a product</Link>}
        />
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Product</th><th>Status</th>
                <th className={styles.num}>Upvotes</th><th className={styles.num}>Comments</th>
                <th className={styles.num}>Views</th><th className={styles.num}>Clicks</th>
                <th>Updated</th><th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className={styles.cellProduct}>
                      <ProductLogo name={p.name} src={p.logo_url} size={36} />
                      <div>
                        <Link href={`/p/${p.slug}`}><strong className="with-icon ugc">{p.featured && <Icon name="star" size={14} style={{ color: "#d4a017" }} />}{p.name}</strong></Link>
                        <span>{p.tagline}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="badge" data-status={p.status}>{STATUS_LABEL[p.status]}</span>
                    {p.status === "approved" && p.launch_date && <span className={styles.noteInline} style={{ color: "var(--text-muted)" }}>Launch: {p.launch_date}</span>}
                    {(p.status === "changes_requested" || p.status === "rejected") && p.review_note && (
                      <span className={styles.noteInline}>{p.review_note}</span>
                    )}
                  </td>
                  <td className={styles.num}>{p.upvote_count}</td>
                  <td className={styles.num}>{p.comment_count}</td>
                  <td className={styles.num}>{p.view_count}</td>
                  <td className={styles.num}>{p.click_count}</td>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>{timeAgo(p.reviewed_at ?? p.submitted_at)}</td>
                  <td>
                    <div className={styles.rowActions}>
                      {p.status !== "rejected" && (
                        <Link href={`/p/${p.slug}/edit`} className={p.status === "changes_requested" ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}>
                          {p.status === "changes_requested" ? "Fix & resubmit" : "Edit"}
                        </Link>
                      )}
                      {p.status === "approved" && <Link href={`/dashboard/analytics?product=${p.id}`} className="btn btn-ghost btn-sm">Analytics</Link>}
                      {p.status === "approved" && <Link href={`/pricing?product=${p.id}#premium`} className="btn btn-ghost btn-sm">Promote</Link>}
                      {p.status === "awaiting_plan" && <Link href={`/pricing?product=${p.id}#premium`} className="btn btn-primary btn-sm">Choose a plan</Link>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
