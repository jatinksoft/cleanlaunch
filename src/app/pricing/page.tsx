import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "@/lib/auth";
import { getPublicStats } from "@/lib/home";
import { getMyApprovedProducts, getTakenWeeks } from "@/lib/promo";
import { AD_PLACEMENTS, CURRENCY, hasBundle, type AdPlacement } from "@/lib/pricing";
import { getPricing } from "@/lib/plans";
import { getSiteSettings } from "@/lib/site-settings";
import { currentWeek, shiftWeek, weekDates, weekLabel } from "@/lib/weeks";
import { formatMoney } from "@/lib/format";
import { env } from "@/lib/env";
import { AskAi } from "@/components/ask-ai";
import { Icon, type IconName } from "@/components/icon";
import { JsonLd } from "@/components/json-ld";
import { PurchaseForm } from "./purchase-form";
import styles from "./pricing.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const [{ premium }, { requirePlan }] = await Promise.all([getPricing(), getSiteSettings()]);
  return {
    title: requirePlan ? "Pricing: Premium launch & ads" : "Pricing: free launch, Premium & ads",
    description: requirePlan
      ? `Launch with Premium for ${formatMoney(premium.price, CURRENCY)} once, or book an exclusive weekly ad slot.`
      : `Launch free forever. Upgrade to Premium for ${formatMoney(premium.price, CURRENCY)} once, or book an exclusive weekly ad slot.`,
    alternates: { canonical: "/pricing" },
  };
}

const FREE_PERKS = [
  "Listed on the weekly launch board",
  "Public product page with upvotes, reviews & discussion",
  "Maker dashboard with views and clicks",
  "Embeddable “Featured on CleanLaunch” badge",
  "Reviewed by a human within 24 hours",
];

/** Shown instead of FREE_PERKS when the admin requires a plan to go live. */
const REVIEW_PERKS = [
  "Reviewed by a human within 24 hours",
  "Private preview of your listing page",
  "Go live any time by choosing a plan",
];

const FREE_FAQ = ["Is the free launch really free?", "Yes. Every approved product is listed on the weekly board with its own page, forever. Premium and ads are optional."] as const;
const PLAN_FAQ = ["Do I need a plan to launch?", "Submitting and review are free. Once approved, choose Premium to publish your listing: it goes live the moment the payment is done."] as const;

const FAQ_REST = [
  ["Is Premium a subscription?", "No. You pay once per product. The badge, priority placement and dofollow link never expire."],
  ["How do weeks work for ads?", "Weeks run Monday to Sunday (UTC). Each placement has exactly one advertiser per week, so nobody competes with you in that slot."],
  ["When does my upgrade go live?", "Instantly after payment. You'll get an email receipt and a notification."],
  ["Can I get a refund?", "If your ad week hasn't started yet, email us and we'll refund or move it. Premium is refundable within 7 days if your listing isn't approved."],
] as const;

export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const sp = await searchParams;
  const user = await getUser();
  const weeks = Array.from({ length: 8 }, (_, i) => shiftWeek(currentWeek(), i));
  const [pricing, stats, products, takenFeed, takenSide, { requirePlan }] = await Promise.all([
    getPricing(),
    getPublicStats(),
    user ? getMyApprovedProducts(user.id) : Promise.resolve(null),
    getTakenWeeks("feed", weeks),
    getTakenWeeks("sidebar", weeks),
    getSiteSettings(),
  ]);
  const FAQ = [requirePlan ? PLAN_FAQ : FREE_FAQ, ...FAQ_REST];
  const liveProducts = products?.filter((p) => p.status === "approved") ?? null; // ads need a live listing
  const weekOptions = weeks.map((w) => ({
    id: w,
    label: weekLabel(w),
    dates: weekDates(w),
    taken: { feed: takenFeed.has(w), sidebar: takenSide.has(w) } as Record<AdPlacement, boolean>,
  }));
  const initialProduct = typeof sp.product === "string" ? sp.product : undefined;
  const initialPlacement: AdPlacement = sp.placement === "sidebar" ? "sidebar" : "feed";
  const { premium, ads } = pricing;
  const bundles = AD_PLACEMENTS.map((k) => ads[k]).filter(hasBundle);
  // One shared bundle line when every ad plan has the same discount; otherwise each card lists its own.
  const sharedBundle = bundles.length === AD_PLACEMENTS.length && bundles.every((b) => b.bundle.minWeeks === bundles[0].bundle.minWeeks && b.bundle.percentOff === bundles[0].bundle.percentOff) ? bundles[0].bundle : null;
  const site = env.NEXT_PUBLIC_SITE_URL;

  const STATS: { label: string; value: string; icon: IconName }[] = [
    { label: "Live products", value: stats.products.toLocaleString(), icon: "rocket" },
    { label: "Upvotes cast", value: stats.upvotes.toLocaleString(), icon: "upvote" },
    { label: "Community members", value: stats.members.toLocaleString(), icon: "users" },
    { label: "Launching today", value: stats.today.toLocaleString(), icon: "flame" },
  ];

  return (
    <div className={`container ${styles.page}`}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
        }}
      />

      <header className={styles.head}>
        <div>
          <h1>Pricing</h1>
          <p className="muted">{requirePlan ? "Submit free. Pay once to go live and stand out" : "Launch free. Pay once to stand out"}, or book a weekly ad. No subscriptions, no surprise renewals.</p>
          <AskAi prompt={`Is it worth launching on CleanLaunch (${site}/pricing)? Compare the free launch, Premium and ads with other launch platforms.`} />
        </div>
        <Link href="/submit" className="btn btn-primary"><Icon name="rocket" size={16} />{requirePlan ? "Submit your product" : "Launch free"}</Link>
      </header>

      <section className={styles.promise}>
        <h2>Launch once. Get discovered on launch day and found long after.</h2>
        <p className="muted">
          Every listing gets an SEO-ready page that Google and AI assistants can read and cite. Premium adds a verified badge,
          priority placement and a dofollow link. Ads put you in front of everyone browsing launches that week.
        </p>
      </section>

      <dl className={styles.stats}>
        {STATS.map((s) => (
          <div key={s.label}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
            <span className="icon-tile" style={{ width: 40, height: 40 }}><Icon name={s.icon} size={18} /></span>
          </div>
        ))}
      </dl>

      <section aria-labelledby="tiers">
        <p className={styles.step} data-tone="warm">Step 1 · Launch</p>
        <h2 id="tiers" className={styles.h2}>Pick your launch tier</h2>
        <p className="muted">Start free. Upgrade once per product whenever you want.</p>

        <div className={styles.tiers}>
          <article className={styles.tier}>
            <div className={styles.tierHead}>
              <div>
                <h3>{requirePlan ? "Free review" : "Free launch"}</h3>
                <p className="muted">{requirePlan ? "Submit and get approved. Choose a plan to go live." : "Everything to go live. No card required."}</p>
              </div>
              <span className="icon-tile" style={{ width: 44, height: 44 }}><Icon name="rocket" size={20} /></span>
            </div>
            <p className={styles.price}><strong>{formatMoney(0, CURRENCY)}</strong> <span>{requirePlan ? "to submit" : "forever"}</span></p>
            <ul className={styles.perks}>{(requirePlan ? REVIEW_PERKS : FREE_PERKS).map((p) => <li key={p}><Icon name="check" size={16} />{p}</li>)}</ul>
            <Link href="/submit" className="btn btn-ghost btn-block">{requirePlan ? "Submit for review" : "Launch for free"}</Link>
          </article>

          <article className={styles.tier} data-premium data-paused={!premium.active || undefined} id="premium">
            <div className={styles.tierHead}>
              <div>
                <h3>{premium.name} {!premium.active && <span className={styles.pausedTag}>Paused</span>}</h3>
                <p className="muted">{premium.blurb}</p>
              </div>
              <span className="icon-tile" data-tone="warning" style={{ width: 44, height: 44 }}><Icon name="trophy" size={20} /></span>
            </div>
            <p className={styles.price}><strong>{formatMoney(premium.price, CURRENCY)}</strong> <span>once per product</span></p>
            <ul className={styles.perks}>
              <li><Icon name="check" size={16} />{requirePlan ? "Your listing goes live on the board" : "Everything in Free"}</li>
              {premium.perks.map((p) => <li key={p}><Icon name="check" size={16} />{p}</li>)}
            </ul>
            <PurchaseForm mode="premium" pricing={pricing} products={products} initialProduct={initialProduct} />
          </article>
        </div>
      </section>

      <section aria-labelledby="ads" id="ads">
        <p className={styles.step} data-tone="cool">Step 2 · Scale reach</p>
        <h2 id="ads" className={styles.h2}>Weekly ad placements</h2>
        <p className="muted">One exclusive advertiser per placement per week.{sharedBundle && ` ${sharedBundle.percentOff}% off when you book ${sharedBundle.minWeeks}+ weeks.`}</p>

        <div className={styles.tiers}>
          {AD_PLACEMENTS.map((k) => (
            <article key={k} className={styles.tier} data-ad={k} data-paused={!ads[k].active || undefined}>
              <div className={styles.tierHead}>
                <div>
                  <h3>{ads[k].name} {!ads[k].active && <span className={styles.pausedTag}>Paused</span>}</h3>
                  <p className="muted">{ads[k].blurb}</p>
                </div>
                <span className="icon-tile" data-tone="info" style={{ width: 44, height: 44 }}><Icon name={k === "feed" ? "megaphone" : "layers"} size={20} /></span>
              </div>
              <p className={styles.price}><strong>{formatMoney(ads[k].price, CURRENCY)}</strong> <span>/ week</span></p>
              <ul className={styles.perks}>
                {ads[k].perks.map((p) => <li key={p}><Icon name="check" size={16} />{p}</li>)}
                {!sharedBundle && hasBundle(ads[k]) && <li><Icon name="check" size={16} />{ads[k].bundle.percentOff}% off when you book {ads[k].bundle.minWeeks}+ weeks</li>}
              </ul>
              {ads[k].active ? (
                <Link href={`/pricing?${new URLSearchParams({ placement: k, ...(initialProduct ? { product: initialProduct } : {}) })}#book`} className="btn btn-primary btn-block">
                  Book {ads[k].name.toLowerCase()} <Icon name="arrowRight" size={16} />
                </Link>
              ) : (
                <span className="btn btn-ghost btn-block" aria-disabled="true">Bookings paused</span>
              )}
            </article>
          ))}
        </div>

        <div className={styles.booking} id="book">
          <div>
            <h3>Book your ad weeks</h3>
            <p className="muted">Pick a placement and the weeks you want. Booked weeks are greyed out. Your ad goes live automatically on Monday 00:00 UTC.</p>
          </div>
          <PurchaseForm key={initialPlacement} mode="ad" pricing={pricing} products={liveProducts} weeks={weekOptions} initialProduct={initialProduct} initialPlacement={initialPlacement} />
        </div>
      </section>

      <section className={styles.faq} aria-labelledby="faq">
        <h2 id="faq" className={styles.h2}>Questions</h2>
        {FAQ.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p className="muted">{a}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
