import Link from "next/link";
import { getAdminStats, getAuditLog, getReviewQueue } from "@/lib/admin";
import { formatMoney, timeAgo } from "@/lib/format";
import { CURRENCY } from "@/lib/pricing";
import { BarChart } from "@/components/bar-chart";
import { ProductLogo } from "@/components/product-logo";
import { ActivityFeed } from "./activity-feed";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Overview" };

export default async function AdminOverview() {
  const [stats, queue, log] = await Promise.all([getAdminStats(), getReviewQueue(), getAuditLog(8)]);

  const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
  const series = (key: "signups" | "products" | "upvotes") => stats.daily.map((d) => ({ label: fmtDay(d.day), value: d[key] }));
  const p = stats.products;
  const live = p.approved ?? 0;
  const ctr = stats.views_7d > 0 ? Math.round((stats.clicks_7d / stats.views_7d) * 100) : 0;

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>Overview</h1>
          <p>What&apos;s happening on Launchevo right now.</p>
        </div>
        <Link href="/admin/review" className="btn btn-primary">Open review queue →</Link>
      </header>

      <section className={styles.kpis} aria-label="Key metrics">
        <Link href="/admin/review" className={`${styles.kpi} ${(p.pending ?? 0) > 0 ? styles.kpiAlert : ""}`}>
          <span>Awaiting review</span>
          <strong>{p.pending ?? 0}</strong>
          <small>{p.changes_requested ?? 0} waiting on makers</small>
        </Link>
        <Link href="/admin/users" className={styles.kpi}>
          <span>Users</span>
          <strong>{stats.users_total.toLocaleString()}</strong>
          <small><b>+{stats.users_7d}</b> this week · {stats.users_confirmed} confirmed</small>
        </Link>
        <Link href="/admin/products?status=approved" className={styles.kpi}>
          <span>Live products</span>
          <strong>{live}</strong>
          <small><b>+{stats.products_7d}</b> submitted this week</small>
        </Link>
        <div className={styles.kpi}>
          <span>Upvotes</span>
          <strong>{stats.upvotes_total.toLocaleString()}</strong>
          <small><b>+{stats.upvotes_7d}</b> this week</small>
        </div>
        <div className={styles.kpi}>
          <span>Comments</span>
          <strong>{stats.comments_total.toLocaleString()}</strong>
          <small><b>+{stats.comments_7d}</b> this week</small>
        </div>
        <div className={styles.kpi}>
          <span>Views → clicks (7d)</span>
          <strong>{stats.views_7d.toLocaleString()}</strong>
          <small>{stats.clicks_7d} clicks · {ctr}% CTR</small>
        </div>
        <Link href="/admin/payments" className={styles.kpi}>
          <span>Revenue (30d)</span>
          <strong>{formatMoney(stats.revenue_30d ?? 0, CURRENCY)}</strong>
          <small>{stats.premium_total ?? 0} Premium · {stats.ads_booked ?? 0} ad weeks booked</small>
        </Link>
        <Link href="/admin/users" className={styles.kpi}>
          <span>Banned users</span>
          <strong>{stats.users_banned}</strong>
          <small>{p.rejected ?? 0} products rejected</small>
        </Link>
      </section>

      <section className={styles.charts} aria-label="Last 30 days">
        <div className="panel"><BarChart title="Signups · 30 days" data={series("signups")} /></div>
        <div className="panel"><BarChart title="Products submitted · 30 days" data={series("products")} /></div>
        <div className="panel"><BarChart title="Upvotes · 30 days" data={series("upvotes")} /></div>
      </section>

      <section className={styles.split}>
        <div className="panel" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "var(--space-4)" }}>
          <div className="section-title">
            <h2>Next up for review</h2>
            <Link href="/admin/review">All →</Link>
          </div>
          {queue.length === 0 ? (
            <p className="muted">Queue is empty. Nice work.</p>
          ) : (
            <div className={styles.queue}>
              {queue.slice(0, 5).map((item) => (
                <Link key={item.id} href={`/admin/review/${item.id}`} className={styles.queueItem}>
                  <ProductLogo name={item.name} src={item.logo_url} size={40} />
                  <div>
                    <strong>{item.name}</strong>
                    <span>{item.tagline}</span>
                  </div>
                  <span className={styles.age}>{timeAgo(item.submitted_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="panel" style={{ display: "grid", gap: "var(--space-4)" }}>
          <div className="section-title">
            <h2>Recent admin activity</h2>
            <Link href="/admin/activity">All →</Link>
          </div>
          <ActivityFeed entries={log} />
        </div>
      </section>
    </>
  );
}
