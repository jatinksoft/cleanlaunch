import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "@/lib/auth";
import { getUpvotedIds } from "@/lib/products";
import { getCategoriesWithCounts, getUpcoming } from "@/lib/home";
import { getActiveAd, getWeekBoard } from "@/lib/promo";
import { CURRENCY } from "@/lib/pricing";
import { getPricing } from "@/lib/plans";
import { currentWeek, isValidWeek, shiftWeek, weekDates, weekEndsAt, weekLabel } from "@/lib/weeks";
import { formatCountdown, formatMoney, msUntil } from "@/lib/format";
import { env } from "@/lib/env";
import { AppShell } from "@/components/app-shell";
import { AskAi } from "@/components/ask-ai";
import { NewsletterForm } from "@/components/newsletter-form";
import { EmptyState, ProductCard } from "@/components/product-card";
import { ProductLogo } from "@/components/product-logo";
import { Countdown } from "@/components/countdown";
import { Icon } from "@/components/icon";
import { JsonLd } from "@/components/json-ld";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: { absolute: "CleanLaunch: launch your product & discover new tools every week" },
  description: "A weekly launch board for new software. Launch free, collect upvotes and reviews from early adopters, and get found on Google and in AI answers.",
  alternates: { canonical: "/" },
};

const FAQ: [string, string][] = [
  ["Is launching free?", "Yes. Every approved product is listed on the weekly board with its own SEO-ready page, forever. Premium and ads are optional."],
  ["How does the weekly board work?", "Products launch on a day of your choice and compete for upvotes within their ISO week (Monday–Sunday, UTC). The top 3 earn a badge for their page."],
  ["How long does review take?", "Usually under 24 hours. If something needs changes, you'll see the reviewer's note in your dashboard and can resubmit in one click."],
  ["What does Premium add?", "A verified badge, priority placement above free listings in your launch week, and a dofollow link. Pay once per product."],
];

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const now = currentWeek();
  const week = isValidWeek(sp.week) && sp.week <= now ? sp.week : now;
  const isCurrent = week === now;

  const [user, board, feedAd, upcoming, categories, pricing] = await Promise.all([
    getUser(),
    getWeekBoard(week, 30),
    getActiveAd("feed", week),
    isCurrent ? getUpcoming(4) : Promise.resolve([]),
    getCategoriesWithCounts().catch(() => []),
    getPricing(),
  ]);
  const feedPlan = pricing.ads.feed;
  const upvoted = await getUpvotedIds(user?.id, board.map((p) => p.id));
  const openSpots = isCurrent && board.length > 0 ? Array.from({ length: Math.max(0, 5 - board.length) }, (_, i) => board.length + i + 1) : [];
  const adAfter = Math.min(3, board.length);
  const ends = weekEndsAt(week);
  const site = env.NEXT_PUBLIC_SITE_URL;

  const sponsored = feedAd ? (
    <a href={`/go/${feedAd.slug}?ad=1`} target="_blank" rel="noopener sponsored" className={styles.promo} data-live data-imp={feedAd.id} data-imp-ad>
      <ProductLogo name={feedAd.name} src={feedAd.logo_url} size={44} />
      <span className="ugc"><strong>{feedAd.name}</strong><small>{feedAd.tagline}</small></span>
      <span className={styles.promoTag}>Promoted <Icon name="external" size={11} /></span>
    </a>
  ) : feedPlan.active ? (
    <Link href="/pricing#ads" className={styles.promo}>
      <span className={styles.promoIcon}><Icon name="megaphone" size={18} /></span>
      <span><strong>This slot is open</strong><small>Feature your product here for {formatMoney(feedPlan.price, CURRENCY)}/week</small></span>
      <span className={styles.promoTag}>Promoted</span>
    </Link>
  ) : null;

  return (
    <AppShell>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: `CleanLaunch ${weekLabel(week)} launches`,
          itemListElement: board.slice(0, 10).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}/p/${p.slug}`, name: p.name })),
        }}
      />

      {sp.welcome === "1" && <p className="notice" role="status">Welcome to CleanLaunch! Upvote what you like, or launch your own product.</p>}
      {sp.newsletter === "confirmed" && <p className="notice" role="status">You&apos;re subscribed! The best launches will land in your inbox every week.</p>}
      {sp.newsletter === "invalid" && <p className="notice" role="alert">That confirmation link is invalid. Please subscribe again.</p>}

      <header className={styles.scoreboard}>
        <div className={styles.weekBadge} aria-hidden>
          <small>Week</small>
          <span>{week.slice(-2)}</span>
        </div>
        <div className={styles.headline}>
          <h1>{isCurrent ? "The board is live" : `The ${weekLabel(week)} board`}</h1>
          <p className="muted">
            {weekDates(week)} · {board.length} {board.length === 1 ? "launch" : "launches"}
            {isCurrent && <> · closes in <strong><Countdown to={ends} initial={formatCountdown(msUntil(ends), true)} compact /></strong></>}
          </p>
          <nav className={styles.stepper} aria-label="Choose week">
            <Link href={`/?week=${shiftWeek(week, -1)}`} scroll={false} aria-label="Previous week"><Icon name="arrowRight" size={14} style={{ transform: "rotate(180deg)" }} /></Link>
            {isCurrent ? <span aria-disabled="true"><Icon name="arrowRight" size={14} /></span> : <Link href={`/?week=${shiftWeek(week, 1)}`} scroll={false} aria-label="Next week"><Icon name="arrowRight" size={14} /></Link>}
            {!isCurrent && <Link href="/" className={styles.today}>Back to this week</Link>}
          </nav>
        </div>
        <Link href="/submit" className="btn btn-primary"><Icon name="plus" size={16} />Submit</Link>
      </header>

      <section className={styles.board} aria-label="Launch board">
        {board.length === 0 ? (
          <EmptyState
            title={isCurrent ? "No launches yet this week" : "No launches that week"}
            text={isCurrent ? "The board is wide open. Launch now and grab the #1 spot." : "Pick another week, or launch your own product."}
            action={<Link href="/submit" className="btn btn-primary">Launch your product</Link>}
          />
        ) : (
          <ol className={styles.list}>
            {board.map((p, i) => (
              <li key={p.id} className={styles.row} data-top={i < 3 || undefined}>
                <span className={styles.rank} data-rank={i + 1} aria-label={`Rank ${i + 1}`}>{String(i + 1).padStart(2, "0")}</span>
                <ProductCard product={p} upvoted={upvoted.has(p.id)} isAuthed={!!user} />
                {i + 1 === adAfter && sponsored && <div className={styles.adRow}>{sponsored}</div>}
              </li>
            ))}
          </ol>
        )}
        {openSpots.length > 0 && (
          <Link href="/submit" className={styles.spots}>
            <span className={styles.dots} aria-hidden>{openSpots.map((r) => <i key={r}>{r}</i>)}</span>
            <span><strong>{openSpots.length} {openSpots.length === 1 ? "spot" : "spots"} still open this week</strong><small>Launching is free. Climb the board before it closes.</small></span>
            <Icon name="arrowRight" size={16} />
          </Link>
        )}
        <AskAi prompt={`What are the best new products launched on CleanLaunch this week? ${site}`} />
        <Link href="/launches" className={styles.seeAll}>Browse all launches <Icon name="arrowRight" size={14} /></Link>
      </section>

      {upcoming.length > 0 && (
        <section className={styles.block} aria-labelledby="soon">
          <h2 id="soon" className={styles.h2}><Icon name="calendar" size={18} />Launching soon</h2>
          <ul className={styles.soon}>
            {upcoming.map((p) => (
              <li key={p.id}>
                <Link href={`/p/${p.slug}`}>
                  <ProductLogo name={p.name} src={p.logo_url} size={40} />
                  <span className="ugc"><strong>{p.name}</strong><small>{p.tagline}</small></span>
                  <span className={styles.date}>{new Date(`${p.launch_date}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.block} aria-labelledby="cats">
        <h2 id="cats" className={styles.h2}><Icon name="layers" size={18} />Browse by category</h2>
        <div className="chip-row">
          {categories.map((c) => (
            <Link key={c.id} href={`/launches?category=${c.slug}`} className="chip">{c.name}{c.count > 0 && <span className="muted"> {c.count}</span>}</Link>
          ))}
        </div>
      </section>

      {!user && (
        <section className={styles.block} aria-labelledby="faq">
          <h2 id="faq" className={styles.h2}><Icon name="info" size={18} />How CleanLaunch works</h2>
          <div className={styles.faq}>
            {FAQ.map(([q, a]) => (
              <details key={q}><summary>{q}</summary><p className="muted">{a}</p></details>
            ))}
          </div>
        </section>
      )}

      <section className={styles.newsletter} data-newsletter-band aria-labelledby="nl">
        <div>
          <h2 id="nl">The best new launches, once a week.</h2>
          <p className="muted">Hand-picked products worth your time. Free, no spam.</p>
        </div>
        <NewsletterForm size="lg" />
      </section>
    </AppShell>
  );
}
