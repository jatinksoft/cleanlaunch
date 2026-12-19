import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getMakerProducts, getProductAnalytics } from "@/lib/dashboard";
import { BarChart } from "@/components/bar-chart";
import { ProductLogo } from "@/components/product-logo";
import { EmptyState } from "@/components/product-card";
import { Icon } from "@/components/icon";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata = { title: "Analytics" };

const RANGES = [7, 30, 90] as const;
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "–");

export default async function AnalyticsPage({ searchParams }: PageProps<"/dashboard/analytics">) {
  const user = await requireUser("/dashboard/analytics");
  const sp = await searchParams;
  const days = RANGES.find((r) => String(r) === sp.days) ?? 30;
  const supabase = await createClient();
  const load = (id: string) => Promise.all([
    supabase.from("products").select("id, slug, name, logo_url").eq("id", id).maybeSingle(),
    getProductAnalytics(id, days),
  ]);
  // Any product id is accepted (admins can open any); access is checked by the database.
  // With ?product= the product, its numbers and the picker list load in one parallel round.
  const asked = typeof sp.product === "string" ? sp.product : null;
  const [makerProducts, early] = await Promise.all([getMakerProducts(user.id), asked ? load(asked) : null]);
  const live = makerProducts.filter((p) => p.status === "approved");
  const productId = asked ?? live[0]?.id;
  if (!productId) {
    return (
      <>
        <header className={styles.head}><div><h1>Analytics</h1><p>Impressions, page views and clicks for your live products.</p></div></header>
        <EmptyState icon="chart" title="No live products yet" text="Analytics start as soon as your product is approved and on the board." action={<Link href="/submit" className="btn btn-primary">Launch a product</Link>} />
      </>
    );
  }

  const [{ data: product }, rows] = early ?? (await load(productId));
  if (!product || !rows) {
    return (
      <>
        <header className={styles.head}><div><h1>Analytics</h1></div></header>
        <p className="notice" role="alert">Analytics aren&apos;t available for this product.</p>
      </>
    );
  }

  const sum = (k: keyof Omit<(typeof rows)[number], "day">) => rows.reduce((s, d) => s + d[k], 0);
  const t = { imp: sum("impressions"), views: sum("views"), clicks: sum("clicks"), adImp: sum("ad_impressions"), adClicks: sum("ad_clicks") };
  const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
  const series = (k: keyof Omit<(typeof rows)[number], "day">) => rows.map((d) => ({ label: fmtDay(d.day), value: d[k] }));
  const href = (q: Record<string, string | number>) => `/dashboard/analytics?${new URLSearchParams({ product: productId, days: String(days), ...Object.fromEntries(Object.entries(q).map(([k, v]) => [k, String(v)])) })}`;

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1 className="with-icon ugc"><ProductLogo name={product.name} src={product.logo_url} size={32} />{product.name}</h1>
          <p>Last {days} days · visitors are counted once per 30 minutes, bots excluded.</p>
        </div>
        <div className="chip-row">
          {RANGES.map((r) => <Link key={r} href={href({ days: r })} className="chip" aria-current={r === days ? "page" : undefined}>{r} days</Link>)}
          <Link href={`/p/${product.slug}`} className="btn btn-ghost btn-sm"><Icon name="external" size={14} />View page</Link>
        </div>
      </header>

      {live.length > 1 && (
        <nav className="chip-row" aria-label="Choose product">
          {live.map((p) => <Link key={p.id} href={href({ product: p.id })} className="chip ugc" aria-current={p.id === productId ? "page" : undefined}>{p.name}</Link>)}
        </nav>
      )}

      <section className={styles.kpis} aria-label="Totals">
        <div className={styles.kpi}><span>Impressions</span><strong>{t.imp.toLocaleString()}</strong><small>seen in lists & boards</small></div>
        <div className={styles.kpi}><span>Page views</span><strong>{t.views.toLocaleString()}</strong><small>{pct(t.views, t.imp)} of impressions</small></div>
        <div className={styles.kpi}><span>Website clicks</span><strong>{t.clicks.toLocaleString()}</strong><small>{pct(t.clicks, t.views)} of page views</small></div>
        <div className={styles.kpi}><span>Click-through</span><strong>{pct(t.clicks, t.imp)}</strong><small>clicks ÷ impressions</small></div>
      </section>

      <section className={styles.charts} style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }} aria-label="Daily">
        <div className="panel"><BarChart title="Impressions" data={series("impressions")} /></div>
        <div className="panel"><BarChart title="Page views" data={series("views")} /></div>
        <div className="panel"><BarChart title="Website clicks" data={series("clicks")} /></div>
      </section>

      {t.adImp + t.adClicks > 0 ? (
        <>
          <section className={styles.kpis} aria-label="Ad performance">
            <div className={styles.kpi}><span>Ad impressions</span><strong>{t.adImp.toLocaleString()}</strong><small>feed & sidebar slots</small></div>
            <div className={styles.kpi}><span>Ad clicks</span><strong>{t.adClicks.toLocaleString()}</strong><small>to your website</small></div>
            <div className={styles.kpi}><span>Ad CTR</span><strong>{pct(t.adClicks, t.adImp)}</strong><small>clicks ÷ impressions</small></div>
          </section>
          <section className={styles.charts} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }} aria-label="Ad daily">
            <div className="panel"><BarChart title="Ad impressions" data={series("ad_impressions")} /></div>
            <div className="panel"><BarChart title="Ad clicks" data={series("ad_clicks")} /></div>
          </section>
        </>
      ) : (
        <Link href={`/pricing?product=${product.id}#ads`} className="panel with-icon" style={{ justifyContent: "space-between" }}>
          <span><strong>Want more impressions?</strong> <span className="muted">Book a feed or sidebar ad; its results show up here.</span></span>
          <Icon name="arrowRight" size={16} />
        </Link>
      )}
    </>
  );
}
