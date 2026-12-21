import { Suspense } from "react";
import Link from "next/link";
import { Bone } from "@/components/skeleton";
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
import { DaySky } from "@/components/day-sky";
import dash from "./overview.module.css";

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

  const notice = Object.keys(NOTICES).find((k) => sp[k]);
  const needsAction = products.filter((p) => p.status === "changes_requested");
  const inReview = products.filter((p) => p.status === "pending");
  const needsPlan = products.filter((p) => p.status === "awaiting_plan");
  const live = products.filter((p) => p.status === "approved");
  const sum = (k: "upvote_count" | "comment_count" | "view_count" | "click_count") => live.reduce((s, p) => s + p[k], 0);
  const views = sum("view_count");
  const clicks = sum("click_count");
  const firstName = profile?.full_name?.split(" ")[0] ?? "there";

  return (
    <>
      {notice && <p className="notice" role="status">{NOTICES[notice]}</p>}
      {sp.password === "updated" && <p className="notice" role="status">Your password has been updated.</p>}

      <header className={dash.hero}>
        <DaySky />
        <div className={dash.heroText}>
          <p className={dash.kicker}><span className={dash.live} aria-hidden="true" />Mission control · {new Date().toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" })}</p>
          <h1 className="ugc">Hi, {firstName}</h1>
          <p className={dash.lede}>
            {needsAction.length > 0
              ? `${needsAction.length} product${needsAction.length === 1 ? " needs" : "s need"} a fix before liftoff.`
              : live.length > 0
                ? `You have ${live.length} live product${live.length === 1 ? "" : "s"}. Here's how they're doing.`
                : "Launch your first product and start collecting upvotes."}
          </p>
          <dl className={dash.stats}>
            <div><dt>Live</dt><dd>{live.length}</dd><small>{inReview.length} in review</small></div>
            <div><dt>Views</dt><dd>{views.toLocaleString()}</dd><small>all time</small></div>
            <div><dt>Clicks</dt><dd>{clicks.toLocaleString()}</dd><small>{views ? Math.round((clicks / views) * 100) : 0}% click-through</small></div>
            <div><dt>Upvotes</dt><dd>{sum("upvote_count").toLocaleString()}</dd><small>{sum("comment_count")} comments</small></div>
          </dl>
          <div className={dash.cta}>
            <Link href="/submit" className={dash.primary}><Icon name="rocket" size={16} />New launch</Link>
            <Link href="/dashboard/analytics" className={dash.ghost}>Open analytics</Link>
          </div>
        </div>
        <Orbit products={products} />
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


      {live.length > 0 && (
        <Suspense fallback={<section className={styles.charts} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }} aria-hidden="true"><Bone h={220} r={12} /><Bone h={220} r={12} /></section>}>
          <TrafficCharts productIds={live.map((p) => p.id)} />
        </Suspense>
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
                <Link key={p.id} href={`/dashboard/products/${p.slug}`} className={styles.queueItem}>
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

const ORBIT_STATUS: Record<string, string> = { approved: "Live", pending: "In review", changes_requested: "Needs a fix", awaiting_plan: "Needs a plan", draft: "Draft", rejected: "Rejected" };

/**
 * The hero's picture: your products as satellites around a planet, coloured by status (live ones glow and
 * orbit closest). Static SVG + CSS rotation; up to 8 shown, the planet shows the total.
 */
function Orbit({ products }: { products: { id: string; name: string; status: string }[] }) {
  const shown = [...products].sort((a, b) => Number(b.status === "approved") - Number(a.status === "approved")).slice(0, 8);
  const rings = [58, 82, 104];
  return (
    <figure className={dash.orbit}>
      <svg viewBox="0 0 240 240" aria-hidden="true">
        {rings.map((r) => <circle key={r} cx="120" cy="120" r={r} className={dash.ring} />)}
        <circle cx="120" cy="120" r="30" className={dash.planet} />
        <ellipse cx="120" cy="120" rx="44" ry="10" className={dash.planetRing} />
        <text x="120" y="117" className={dash.planetNum}>{products.length}</text>
        <text x="120" y="131" className={dash.planetLabel}>{products.length === 1 ? "product" : "products"}</text>
        {shown.map((p, i) => {
          const r = rings[p.status === "approved" ? 0 : p.status === "pending" || p.status === "awaiting_plan" ? 1 : 2];
          const angle = (i / Math.max(1, shown.length)) * 360;
          return (
            <g key={p.id} className={dash.sat} style={{ animationDuration: `${40 + r / 2}s`, rotate: `${angle}deg` }}>
              <circle cx={120 + r} cy="120" r="7" data-status={p.status} />
            </g>
          );
        })}
        <g className={dash.rocketPath}>
          <path d="M120 16 C 170 18 214 58 222 108" className={dash.trail} />
          <path d="M222 112 l-5 -10 l10 0 Z" className={dash.trailHead} />
        </g>
      </svg>
      {shown.length > 0 && (
        <figcaption>
          {[...new Set(shown.map((p) => p.status))].map((s) => <span key={s}><i data-status={s} />{ORBIT_STATUS[s] ?? s}</span>)}
        </figcaption>
      )}
    </figure>
  );
}

const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

/** 14-day charts stream in after the hero: the events query is the slowest on this page. */
async function TrafficCharts({ productIds }: { productIds: string[] }) {
  const traffic = await getMakerTraffic(productIds);
  return (
    <section className={styles.charts} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }} aria-label="Last 14 days">
      <div className="panel"><BarChart title="Views · 14 days" data={traffic.map((d) => ({ label: fmtDay(d.day), value: d.views }))} /></div>
      <div className="panel"><BarChart title="Website clicks · 14 days" data={traffic.map((d) => ({ label: fmtDay(d.day), value: d.clicks }))} /></div>
    </section>
  );
}
