import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getPublicStats } from "@/lib/home";
import { getAdWeekOptions } from "@/lib/promo";
import { AD_PLACEMENTS, CURRENCY, hasBundle } from "@/lib/pricing";
import { getPricing } from "@/lib/plans";
import { getSiteSettings } from "@/lib/site-settings";
import { formatMoney } from "@/lib/format";
import { env } from "@/lib/env";
import { AskAi } from "@/components/ask-ai";
import { Icon, type IconName } from "@/components/icon";
import { JsonLd } from "@/components/json-ld";
import { AdPurchase, PremiumPurchase, PurchaseSkeleton } from "./purchase-slots";
import { BookLink } from "./book-link";
import { DaySky } from "@/components/day-sky";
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
  "Embeddable “Featured on Launchevo” badge",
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
  ["How do weeks work for ads?", "Weeks run Monday to Sunday, starting 00:00 UTC (5:30 AM IST). You can book from next week on. Each placement has exactly one advertiser per week, so nobody competes with you in that slot."],
  ["When does my upgrade go live?", "Instantly after payment. You'll get an email receipt and a notification."],
  ["Can I get a refund?", "If your ad week hasn't started yet, email us and we'll refund or move it. Premium is refundable within 7 days if your listing isn't approved."],
] as const;

/**
 * Prerendered from cached plans, stats and booked weeks. Only the two checkout forms depend on the
 * visitor (their products, ?product= / ?placement=), so they stream in.
 */
export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const [pricing, stats, weekOptions, { requirePlan }] = await Promise.all([
    getPricing(),
    getPublicStats(),
    getAdWeekOptions(),
    getSiteSettings(),
  ]);
  const FAQ = [requirePlan ? PLAN_FAQ : FREE_FAQ, ...FAQ_REST];
  const { premium, ads } = pricing;
  const bundles = AD_PLACEMENTS.map((k) => ads[k]).filter(hasBundle);
  // One shared bundle line when every ad plan has the same discount; otherwise each card lists its own.
  const sharedBundle = bundles.length === AD_PLACEMENTS.length && bundles.every((b) => b.bundle.minWeeks === bundles[0].bundle.minWeeks && b.bundle.percentOff === bundles[0].bundle.percentOff) ? bundles[0].bundle : null;
  const site = env.NEXT_PUBLIC_SITE_URL;
  const support = process.env.SUPPORT_EMAIL;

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

      <header className={styles.hero}>
        <DaySky />
        <Altitude stops={[
          ["Free launch", requirePlan ? "—" : formatMoney(0, CURRENCY)],
          [premium.name, formatMoney(premium.price, CURRENCY)],
          ["Weekly ad", formatMoney(Math.min(...AD_PLACEMENTS.map((k) => ads[k].price)), CURRENCY)],
        ]} />
        <span className={styles.eyebrow}><Icon name="sparkles" size={14} />Simple, one-time pricing</span>
        <h1>Launch once. Get discovered on launch day and found long after.</h1>
        <p className="muted">
          {requirePlan ? "Submit free. Pay once to go live and stand out" : "Launch free. Pay once to stand out"}, or book a weekly ad.
          No subscriptions, no surprise renewals.
        </p>
        <div className={styles.heroCtas}>
          <Link href="/submit" className="btn btn-primary"><Icon name="rocket" size={16} />{requirePlan ? "Submit your product" : "Launch free"}</Link>
          <a href="#premium" className="btn btn-ghost">See {premium.name} <Icon name="arrowRight" size={16} /></a>
        </div>
        <ul className={styles.assure}>
          <li><Icon name="checkCircle" size={16} />Pay once per product</li>
          <li><Icon name="shield" size={16} />Human review in 24h</li>
          <li><Icon name="lock" size={16} />Secure checkout</li>
        </ul>
        <AskAi prompt={`Is it worth launching on Launchevo (${site}/pricing)? Compare the free launch, Premium and ads with other launch platforms.`} />
      </header>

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
        <p className={styles.step} data-tone="warm">First · Launch</p>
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
            <Suspense fallback={<PurchaseSkeleton />}>
              <PremiumPurchase pricing={pricing} searchParams={searchParams} />
            </Suspense>
          </article>
        </div>
      </section>

      <section aria-labelledby="compare">
        <h2 id="compare" className={styles.h2}>Compare plans</h2>
        <p className="muted">Everything a listing gets, side by side.</p>
        <div className={styles.compareWrap}>
          <table className={styles.compare}>
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Feature</span></th>
                <th scope="col">{requirePlan ? "Free review" : "Free"}<small>{formatMoney(0, CURRENCY)}</small></th>
                <th scope="col" data-premium>{premium.name}<small>{formatMoney(premium.price, CURRENCY)} once</small></th>
              </tr>
            </thead>
            <tbody>
              {compareRows(requirePlan).map(([label, free, paid]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td><Cell value={free} /></td>
                  <td data-premium><Cell value={paid} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="how" className={styles.how}>
        <div className={styles.howIntro}>
          <h2 id="how" className={styles.h2}>How a launch works</h2>
          <p className="muted">From website link to launch board in a day.</p>
        </div>
        <ol className={styles.steps}>
          {howSteps(requirePlan, premium.name).map((s, i) => (
            <li key={s.title}>
              <span className="icon-tile" data-tone={s.tone} style={{ width: 44, height: 44 }}><Icon name={s.icon} size={20} /></span>
              <small>Step {i + 1}</small>
              <h3>{s.title}</h3>
              <p className="muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.why} aria-label="What every listing gets">
        {WHY.map((w) => (
          <article key={w.title}>
            <Icon name={w.icon} size={20} />
            <h3>{w.title}</h3>
            <p className="muted">{w.body}</p>
          </article>
        ))}
      </section>

      <section aria-labelledby="ads" id="ads">
        <p className={styles.step} data-tone="cool">Then · Scale reach</p>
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
                <Suspense fallback={<Link href={`/pricing?placement=${k}#book`} className="btn btn-primary btn-block">Book {ads[k].name.toLowerCase()} <Icon name="arrowRight" size={16} /></Link>}>
                  <BookLink placement={k} className="btn btn-primary btn-block">
                    Book {ads[k].name.toLowerCase()} <Icon name="arrowRight" size={16} />
                  </BookLink>
                </Suspense>
              ) : (
                <span className="btn btn-ghost btn-block" aria-disabled="true">Bookings paused</span>
              )}
            </article>
          ))}
        </div>

        <div className={styles.booking} id="book">
          <div>
            <h3>Book your ad weeks</h3>
            <p className="muted">Pick a placement and the weeks you want. Booked weeks are greyed out. Your ad goes live automatically on Monday 00:00 UTC (5:30 AM IST) and runs until Sunday night.</p>
          </div>
          <Suspense fallback={<PurchaseSkeleton tall />}>
            <AdPurchase pricing={pricing} weeks={weekOptions} searchParams={searchParams} />
          </Suspense>
        </div>
      </section>

      <section className={styles.faq} aria-labelledby="faq">
        <div className={styles.faqIntro}>
          <h2 id="faq" className={styles.h2}>Questions</h2>
          <p className="muted">{support ? "Can’t find your answer? Write to us and a real person replies." : "Short answers to what makers ask most."}</p>
          {support && <a href={`mailto:${support}`} className="btn btn-ghost"><Icon name="mail" size={16} />Email us</a>}
        </div>
        <div className={styles.faqList}>
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}<Icon name="plus" size={16} /></summary>
              <p className="muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={styles.cta}>
        <div>
          <h2>Ready to launch?</h2>
          <p>Paste your website and we fill in the details. It takes about two minutes.</p>
        </div>
        <Link href="/submit" className="btn btn-primary"><Icon name="rocket" size={16} />{requirePlan ? "Submit your product" : "Launch free"}</Link>
      </section>
    </div>
  );
}

type CellValue = boolean | string;

function Cell({ value }: { value: CellValue }) {
  if (value === true) return <Icon name="checkCircle" size={18} className={styles.yes} label="Included" />;
  if (value === false) return <span className={styles.no}><span aria-hidden="true">—</span><span className="sr-only">Not included</span></span>;
  return <span className={styles.note}>{value}</span>;
}

function compareRows(requirePlan: boolean): [string, CellValue, CellValue][] {
  return [
    ["Human review within 24 hours", true, true],
    ["Live on the weekly launch board", !requirePlan, true],
    ["Product page with upvotes, reviews & discussion", requirePlan ? "Private preview" : true, true],
    ["Maker dashboard with views & clicks", true, true],
    ["“Featured on Launchevo” badge", !requirePlan, true],
    ["Verified badge", false, true],
    ["Priority placement in launch week", false, true],
    ["Link to your website", requirePlan ? false : "nofollow", "dofollow"],
    ["Featured on the homepage in launch week", false, true],
  ];
}

function howSteps(requirePlan: boolean, planName: string): { title: string; body: string; icon: IconName; tone?: string }[] {
  return [
    { title: "Submit", body: "Paste your website. We pull the name, logo and description. Add screenshots in the same form.", icon: "upload" },
    { title: "Human review", body: "A real person checks your listing within 24 hours. You get an email either way.", icon: "shield", tone: "info" },
    requirePlan
      ? { title: "Choose a plan, go live", body: `Pick ${planName} and your listing is published the moment payment is done.`, icon: "rocket", tone: "warning" }
      : { title: "Launch day", body: "You go live on your launch date, collect upvotes and get a recap email the next day.", icon: "rocket", tone: "warning" },
  ];
}

const WHY: { title: string; body: string; icon: IconName }[] = [
  { title: "SEO-ready page", body: "Every listing gets a fast, structured page that search engines index.", icon: "globe" },
  { title: "Cited by AI assistants", body: "Clean metadata so ChatGPT, Perplexity and others can read and cite you.", icon: "sparkles" },
  { title: "Real makers, real feedback", body: "Upvotes, reviews and discussion from people who build products.", icon: "users" },
  { title: "Yours forever", body: "No renewals. Your page and everything you paid for stay put.", icon: "infinity" },
];

/** Pricing's own hero picture: a rocket climbing past three altitude marks, one per way to launch. Decorative. */
function Altitude({ stops }: { stops: [string, string][] }) {
  return (
    <svg className={styles.altitude} viewBox="0 0 170 300" aria-hidden="true">
      <path d="M40 290 C 40 200, 60 130, 52 30" className={styles.altTrail} />
      {stops.map(([name, price], i) => {
        const y = 250 - i * 95;
        return (
          <g key={name} className={styles.altStop}>
            <line x1="20" x2="62" y1={y} y2={y} />
            <circle cx={i === 0 ? 40 : i === 1 ? 47 : 53} cy={y} r="4" />
            <text x="72" y={y - 2}>{name}</text>
            <text x="72" y={y + 13} className={styles.altPrice}>{price}</text>
          </g>
        );
      })}
      <g transform="translate(52 22)" className={styles.altRocket}>
        <path d="M0 -15 C6 -9 7 0 5 7 L-5 7 C-7 0 -6 -9 0 -15Z" />
        <path d="M-5 2 L-10 9 L-5 7Z M5 2 L10 9 L5 7Z" />
        <circle cx="0" cy="-5" r="2.2" className={styles.altWindow} />
        <path d="M-3 9 L0 18 L3 9Z" className={styles.altFlame} />
      </g>
    </svg>
  );
}
