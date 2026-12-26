import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getBillingOverview, LIMITS, type BillingPayment } from "@/lib/billing";
import { getPricing } from "@/lib/plans";
import { CURRENCY } from "@/lib/pricing";
import { formatMoney } from "@/lib/format";
import { currentWeek, weekDates, weekLabel } from "@/lib/weeks";
import { STATUS_LABEL } from "@/lib/types";
import { ProductLogo } from "@/components/product-logo";
import { EmptyState } from "@/components/product-card";
import { Icon } from "@/components/icon";
import ui from "@/components/console.module.css";
import styles from "./billing.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Plan & billing" };

const PAY_LABEL: Record<BillingPayment["status"], string> = { paid: "Paid", refunded: "Refunded", failed: "Not completed", pending: "Processing" };

export default async function BillingPage() {
  const user = await requireUser("/dashboard/billing");
  const [{ products, payments, ads, history, submittedToday: today }, pricing] = await Promise.all([getBillingOverview(user.id), getPricing()]);
  const { premium } = pricing;
  const thisWeek = currentWeek();

  const premiumCount = products.filter((p) => p.is_premium).length;
  const inReview = products.filter((p) => p.status === "pending").length;
  const spent = payments.filter((p) => p.status === "paid").reduce((sum, p) => sum + p.amount_cents, 0);
  const upcomingAds = ads.filter((a) => a.status === "active" && a.iso_week >= thisWeek);
  const canUpgrade = (status: string) => premium.active && (status === "approved" || status === "awaiting_plan");

  return (
    <>
      <header className={ui.head}>
        <div>
          <h1>Plan &amp; billing</h1>
          <p>Your plans, ad bookings, payments and usage limits in one place.</p>
        </div>
        <Link href="/pricing" className="btn btn-ghost"><Icon name="tag" size={16} />View pricing</Link>
      </header>

      <section className={ui.kpis} aria-label="Summary">
        <div className={ui.kpi}><span>Premium products</span><strong>{premiumCount}</strong><small>of {products.length} submitted</small></div>
        <div className={ui.kpi}><span>Upcoming ad weeks</span><strong>{upcomingAds.length}</strong><small>{upcomingAds.some((a) => a.iso_week === thisWeek) ? "one is live this week" : "booked ahead"}</small></div>
        <div className={ui.kpi}><span>Total spent</span><strong>{formatMoney(spent, CURRENCY)}</strong><small>{((n) => `${n} ${n === 1 ? "payment" : "payments"}`)(payments.filter((p) => p.status === "paid" && p.amount_cents > 0).length)}</small></div>
        <div className={ui.kpi}><span>In review</span><strong>{inReview}/{LIMITS.inReview}</strong><small>products waiting</small></div>
      </section>

      <section className="panel" aria-labelledby="plans">
        <div className={styles.sectionHead}>
          <h2 id="plans">Your products</h2>
          <p className="muted">Each product has its own plan. {premium.name} is a one-time payment and never expires.</p>
        </div>
        {products.length === 0 ? (
          <EmptyState title="No products yet" text="Submit a product to pick a plan for it." action={<Link href="/submit" className="btn btn-primary">Launch a product</Link>} />
        ) : (
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead>
                <tr><th>Product</th><th>Status</th><th>Plan</th><th className={ui.num}>Screenshots</th><th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className={ui.cellProduct}>
                        <ProductLogo name={p.name} src={p.logo_url} size={32} />
                        <div><Link href={`/p/${p.slug}`}><strong className="ugc">{p.name}</strong></Link></div>
                      </div>
                    </td>
                    <td><span className="badge" data-status={p.status}>{STATUS_LABEL[p.status]}</span></td>
                    <td>
                      {p.is_premium
                        ? <span className={styles.plan} data-plan="premium"><Icon name="trophy" size={13} />{premium.name}</span>
                        : <span className={styles.plan}>Free</span>}
                    </td>
                    <td className={ui.num}>
                      <Meter value={p.screenshots} max={LIMITS.screenshots} compact />
                    </td>
                    <td className={styles.action}>
                      {p.is_premium ? (
                        <span className={styles.ok}><Icon name="checkCircle" size={15} />Active for life</span>
                      ) : canUpgrade(p.status) ? (
                        <Link href={`/pricing?product=${p.id}#premium`} className="btn btn-primary btn-sm"><Icon name="trophy" size={14} />Go {premium.name}</Link>
                      ) : (
                        <span className="muted">Available after approval</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className={styles.split}>
        <section className="panel" aria-labelledby="usage">
          <div className={styles.sectionHead}>
            <h2 id="usage">Usage &amp; limits</h2>
            <p className="muted">Fair-use limits that keep the board spam-free.</p>
          </div>
          <ul className={styles.meters}>
            <li><span>Waiting for review</span><Meter value={inReview} max={LIMITS.inReview} /></li>
            <li><span>Submitted in the last 24 hours</span><Meter value={today} max={LIMITS.perDay} /></li>
            <li><span>Screenshots per product</span><small className="muted">Up to {LIMITS.screenshots} each, shown in the table above</small></li>
          </ul>
        </section>

        <section className="panel" aria-labelledby="perks">
          <div className={styles.sectionHead}>
            <h2 id="perks">{premium.name} includes</h2>
            <p className="muted">{formatMoney(premium.price, CURRENCY)} once per product.</p>
          </div>
          <ul className={styles.perks}>
            {premium.perks.map((perk) => <li key={perk}><Icon name="check" size={15} />{perk}</li>)}
          </ul>
        </section>
      </div>

      <section className="panel" aria-labelledby="ads">
        <div className={styles.sectionHead}>
          <h2 id="ads">Ad bookings</h2>
          <Link href="/pricing#ads" className="btn btn-ghost btn-sm"><Icon name="megaphone" size={14} />Book an ad</Link>
        </div>
        {ads.length === 0 ? (
          <p className={styles.empty}>No ad weeks booked yet. Ads put your product in front of everyone browsing that week.</p>
        ) : (
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead><tr><th>Week</th><th>Placement</th><th>Product</th><th>Status</th></tr></thead>
              <tbody>
                {ads.map((a) => {
                  const state = a.status === "reserved" ? "Awaiting payment" : a.iso_week === thisWeek ? "Live now" : a.iso_week > thisWeek ? "Scheduled" : "Ended";
                  return (
                    <tr key={a.id}>
                      <td><strong>{weekLabel(a.iso_week)}</strong><span className={ui.noteInline} style={{ color: "var(--text-muted)" }}>{weekDates(a.iso_week)}</span></td>
                      <td>{pricing.ads[a.placement].name}</td>
                      <td>{a.product ? <Link href={`/p/${a.product.slug}`} className="ugc">{a.product.name}</Link> : "—"}</td>
                      <td><span className={styles.state} data-state={state}>{state}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="history">
        <div className={styles.sectionHead}>
          <h2 id="history">Payment history</h2>
        </div>
        {history.length === 0 ? (
          <p className={styles.empty}>No payments yet.</p>
        ) : (
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead><tr><th>Date</th><th>Item</th><th className={ui.num}>Amount</th><th>Status</th><th><span className="sr-only">Receipt</span></th></tr></thead>
              <tbody>
                {history.map((p) => (
                  <tr key={p.id}>
                    <td>{new Date(p.paid_at ?? p.created_at).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })}</td>
                    <td>
                      <strong>{p.kind === "directory" ? `Done-for-you: ${p.label}` : p.kind === "seo_kit" ? "SEO growth kit" : p.kind === "premium" ? premium.name : `${pricing.ads[p.kind === "ad_feed" ? "feed" : "sidebar"].name} · ${p.weeks.length} ${p.weeks.length === 1 ? "week" : "weeks"}`}</strong>
                      {p.product && <span className={ui.noteInline} style={{ color: "var(--text-muted)" }}>{p.product.name}</span>}
                    </td>
                    <td className={ui.num}>{p.amount_cents === 0 && p.status === "paid" ? "Free" : formatMoney(p.amount_cents, p.currency)}</td>
                    <td>{((label) => <span className={styles.state} data-state={label}>{label}</span>)(p.amount_cents === 0 && p.status === "paid" ? "Granted" : PAY_LABEL[p.status])}</td>
                    <td>{p.status !== "pending" && p.status !== "failed" && <Link href={`/dashboard/billing/receipt/${p.kind === "directory" ? "d" : p.kind === "seo_kit" ? "k" : "p"}-${p.id}`} className={styles.receipt}>Receipt</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Meter({ value, max, compact = false }: { value: number; max: number; compact?: boolean }) {
  const full = value >= max;
  return (
    <span className={styles.meter} data-compact={compact || undefined} data-full={full || undefined}>
      {!compact && <i aria-hidden="true"><b style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></i>}
      <em>{value}/{max}</em>
    </span>
  );
}
