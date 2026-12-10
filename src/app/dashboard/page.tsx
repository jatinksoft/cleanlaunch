import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { getMakerProducts, getMakerTraffic, getNotifications } from "@/lib/dashboard";
import { timeAgo } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/types";
import { BarChart } from "@/components/bar-chart";
import { ProductLogo } from "@/components/product-logo";
import { EmptyState } from "@/components/product-card";
import { NotificationList } from "./notification-list";
import styles from "@/components/console.module.css";
import { Icon } from "@/components/icon";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Overview" };

const NOTICES: Record<string, string> = {
  submitted: "Submitted! Our team will review it shortly. You'll get a notification here.",
  resubmitted: "Resubmitted. Your product is back in the review queue.",
};

export default async function DashboardOverview({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const [sp, profile, products, notifications] = await Promise.all([
    searchParams,
    getProfileRole(user.id),
    getMakerProducts(user.id),
    getNotifications(user.id, 5),
  ]);
  const traffic = await getMakerTraffic(products.filter((p) => p.status === "approved").map((p) => p.id));

  const notice = Object.keys(NOTICES).find((k) => sp[k]);
  const needsAction = products.filter((p) => p.status === "changes_requested");
  const inReview = products.filter((p) => p.status === "pending");
  const needsPlan = products.filter((p) => p.status === "awaiting_plan");
  const live = products.filter((p) => p.status === "approved");
  const sum = (k: "upvote_count" | "comment_count" | "view_count" | "click_count") => live.reduce((s, p) => s + p[k], 0);
  const views = sum("view_count");
  const clicks = sum("click_count");
  const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
  const firstName = profile?.full_name?.split(" ")[0] ?? "there";

  return (
    <>
      {notice && <p className="notice" role="status">{NOTICES[notice]}</p>}
      {sp.password === "updated" && <p className="notice" role="status">Your password has been updated.</p>}

      <header className={styles.head}>
        <div>
          <h1 className="ugc">Hi, {firstName}</h1>
          <p>
            {live.length > 0
              ? `You have ${live.length} live product${live.length === 1 ? "" : "s"}. Here's how they're doing.`
              : "Launch your first product and start collecting upvotes."}
          </p>
        </div>
      </header>

      {needsAction.map((p) => (
        <section key={p.id} className={styles.alertCard} aria-label={`Action needed on ${p.name}`}>
          <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
            <ProductLogo name={p.name} src={p.logo_url} size={36} />
            <div style={{ flex: 1 }}>
              <strong>Action needed: {p.name}</strong>
              <p className="muted" style={{ fontSize: "var(--text-xs)" }}>Reviewed {p.reviewed_at ? timeAgo(p.reviewed_at) : ""}. Our team asked for a few changes:</p>
            </div>
            <Link href={`/p/${p.slug}/edit`} className="btn btn-primary btn-sm">Fix &amp; resubmit</Link>
          </div>
          {p.review_note && <blockquote>{p.review_note}</blockquote>}
        </section>
      ))}

      {needsPlan.map((p) => (
        <section key={p.id} className={styles.alertCard} aria-label={`${p.name} is approved`}>
          <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
            <ProductLogo name={p.name} src={p.logo_url} size={36} />
            <div style={{ flex: 1 }}>
              <strong>{p.name} is approved</strong>
              <p className="muted" style={{ fontSize: "var(--text-xs)" }}>Choose a plan to publish it. It goes live as soon as the payment is done.</p>
            </div>
            <Link href={`/pricing?product=${p.id}#premium`} className="btn btn-primary btn-sm">Choose a plan</Link>
          </div>
        </section>
      ))}

      <section className={styles.kpis} aria-label="Your stats">
        <div className={styles.kpi}><span>Live products</span><strong>{live.length}</strong><small>{inReview.length} in review</small></div>
        <div className={styles.kpi}><span>Page views</span><strong>{views.toLocaleString()}</strong><small>all time</small></div>
        <div className={styles.kpi}><span>Website clicks</span><strong>{clicks.toLocaleString()}</strong><small>{views ? Math.round((clicks / views) * 100) : 0}% click-through</small></div>
        <div className={styles.kpi}><span>Upvotes</span><strong>{sum("upvote_count")}</strong><small>{sum("comment_count")} comments</small></div>
      </section>

      {live.length > 0 && (
        <section className={styles.charts} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }} aria-label="Last 14 days">
          <div className="panel"><BarChart title="Views · 14 days" data={traffic.map((d) => ({ label: fmtDay(d.day), value: d.views }))} /></div>
          <div className="panel"><BarChart title="Website clicks · 14 days" data={traffic.map((d) => ({ label: fmtDay(d.day), value: d.clicks }))} /></div>
        </section>
      )}

      <section className={styles.split}>
        <div className="panel" style={{ display: "grid", gap: "var(--space-4)" }}>
          <div className="section-title"><h2>Your products</h2><Link href="/dashboard/products">Manage →</Link></div>
          {products.length === 0 ? (
            <EmptyState
              title="Nothing launched yet"
              text="Submitting takes under 5 minutes. We review every product within 24 hours."
              action={<Link href="/submit" className="btn btn-primary">Launch your first product</Link>}
            />
          ) : (
            <div className={styles.queue}>
              {products.slice(0, 5).map((p) => (
                <Link key={p.id} href={`/p/${p.slug}`} className={styles.queueItem}>
                  <ProductLogo name={p.name} src={p.logo_url} size={40} />
                  <div>
                    <strong className="with-icon ugc">{p.featured && <Icon name="star" size={14} style={{ color: "#d4a017" }} />}{p.name}</strong>
                    <span className="with-icon" style={{ gap: "var(--space-3)" }}><span className="with-icon" style={{ gap: 3 }}><Icon name="upvote" size={13} />{p.upvote_count}</span><span className="with-icon" style={{ gap: 3 }}><Icon name="eye" size={13} />{p.view_count}</span><span className="with-icon" style={{ gap: 3 }}><Icon name="external" size={13} />{p.click_count}</span></span>
                  </div>
                  <span className="badge" data-status={p.status}>{STATUS_LABEL[p.status]}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="panel" style={{ display: "grid", gap: "var(--space-4)" }}>
          <div className="section-title"><h2>Notifications</h2><Link href="/dashboard/notifications">All →</Link></div>
          <NotificationList items={notifications} compact />
        </div>
      </section>
    </>
  );
}
