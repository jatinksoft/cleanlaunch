import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getMakerProducts } from "@/lib/dashboard";
import { timeAgo } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/types";
import { ProductLogo } from "@/components/product-logo";
import { EmptyState } from "@/components/product-card";
import { Icon } from "@/components/icon";
import ui from "@/components/console.module.css";
import styles from "./products.module.css";

// Per-visitor page: rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "My products" };

const NEXT_STEP: Record<string, string> = {
  changes_requested: "Fix & resubmit",
  awaiting_plan: "Choose a plan",
  pending: "In the review queue",
  draft: "Finish your draft",
};

export default async function MyProductsPage() {
  const user = await requireUser("/dashboard/products");
  const products = await getMakerProducts(user.id);
  const live = products.filter((p) => p.status === "approved").length;
  const action = products.filter((p) => p.status === "changes_requested" || p.status === "awaiting_plan").length;

  return (
    <>
      <header className={ui.head}>
        <div>
          <h1>My products</h1>
          <p>Open a product to manage its listing, numbers and growth in one workspace.</p>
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
        <>
          <p className={styles.summary}>
            <b>{products.length}</b> {products.length === 1 ? "product" : "products"} · <b>{live}</b> live
            {action > 0 && <> · <b data-warn>{action}</b> {action === 1 ? "needs" : "need"} your attention</>}
          </p>
          <ul className={styles.grid}>
            {products.map((p) => {
              const ctr = p.view_count ? Math.round((p.click_count / p.view_count) * 100) : 0;
              return (
                <li key={p.id} className={styles.card} data-status={p.status}>
                  <Link href={`/dashboard/products/${p.slug}`} className={styles.cover} aria-label={`Open ${p.name} workspace`} />
                  <div className={styles.cardTop}>
                    <ProductLogo name={p.name} src={p.logo_url} size={48} />
                    <div className={styles.cardTitle}>
                      <h2 className="ugc">{p.featured && <Icon name="star" size={14} style={{ color: "#d4a017" }} />}{p.name}</h2>
                      <p className="ugc">{p.tagline}</p>
                    </div>
                  </div>
                  <div className={styles.statusRow}>
                    <span className="badge" data-status={p.status}>{STATUS_LABEL[p.status]}</span>
                    <small>{p.status === "approved" && p.launch_date ? `Launch ${p.launch_date}` : `Updated ${timeAgo(p.reviewed_at ?? p.submitted_at)}`}</small>
                  </div>
                  <dl className={styles.metrics}>
                    <div><dt>Upvotes</dt><dd>{p.upvote_count}</dd></div>
                    <div><dt>Views</dt><dd>{p.view_count}</dd></div>
                    <div><dt>Clicks</dt><dd>{p.click_count}</dd></div>
                    <div><dt>CTR</dt><dd>{ctr}%</dd></div>
                  </dl>
                  <div className={styles.cardFoot}>
                    {NEXT_STEP[p.status] ? <span className={styles.next} data-status={p.status}>{NEXT_STEP[p.status]}</span> : <span className={styles.next}>{p.comment_count} comments</span>}
                    <span className={styles.open}>Open workspace <Icon name="arrowRight" size={14} /></span>
                  </div>
                </li>
              );
            })}
            <li className={styles.addCard}>
              <Link href="/submit"><span><Icon name="plus" size={20} /></span><strong>Launch another product</strong><small>Reviewed by a human within 24 hours</small></Link>
            </li>
          </ul>
        </>
      )}
    </>
  );
}
