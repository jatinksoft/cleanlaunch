import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { getCategoriesWithCounts, getUpcoming } from "@/lib/home";
import { getActiveAd, getWeekBoard } from "@/lib/promo";
import { CURRENCY } from "@/lib/pricing";
import { getPricing } from "@/lib/plans";
import { TAGS } from "@/lib/cache-tags";
import { currentWeek, shiftWeek, weekDates, weekEndsAt, weekLabel, weekRange } from "@/lib/weeks";
import { formatCountdown, formatMoney, msUntil, todayUTC } from "@/lib/format";
import { env } from "@/lib/env";
import { AskAi } from "@/components/ask-ai";
import { NewsletterForm } from "@/components/newsletter-form";
import { EmptyState, ProductCard } from "@/components/product-card";
import { ProductLogo } from "@/components/product-logo";
import { Countdown } from "@/components/countdown";
import { Icon } from "@/components/icon";
import { DaySky } from "@/components/day-sky";
import { JsonLd } from "@/components/json-ld";
import { GuestOnly } from "@/components/viewer";
import styles from "./page.module.css";

const FAQ: [string, string][] = [
  ["Is launching free?", "Yes. Every approved product is listed on the weekly board with its own SEO-ready page, forever. Premium and ads are optional."],
  ["How does the weekly board work?", "Products launch on a day of your choice and compete for upvotes within their ISO week (Monday–Sunday, UTC). The top 3 earn a badge for their page."],
  ["How long does review take?", "Usually under 24 hours. If something needs changes, you'll see the reviewer's note in your dashboard and can resubmit in one click."],
  ["What does Premium add?", "A verified badge, priority placement above free listings in your launch week, and a dofollow link. Pay once per product."],
];

/**
 * The weekly launch board, rendered once and cached for every visitor. `week` omitted = this week.
 * Tags make upvotes, approvals, ads and pricing edits show up immediately; cacheLife covers the
 * Monday rollover and the "closes in" text.
 */
export async function WeekBoard({ week: requested }: { week?: string }) {
  "use cache";
  cacheTag(TAGS.board, TAGS.ads, TAGS.catalog, TAGS.pricing);
  cacheLife("board");
  const now = currentWeek();
  const week = requested && requested < now ? requested : now;
  const isCurrent = week === now;

  const [board, feedAd, upcoming, categories, pricing] = await Promise.all([
    getWeekBoard(week, 30),
    getActiveAd("feed", week),
    isCurrent ? getUpcoming(4) : Promise.resolve([]),
    getCategoriesWithCounts().catch(() => []),
    getPricing(),
  ]);
  const feedPlan = pricing.ads.feed;
  const openSpots = isCurrent ? Array.from({ length: Math.max(0, 5 - board.length) }, (_, i) => board.length + i + 1) : [];
  const adAfter = Math.min(3, board.length);
  const ends = weekEndsAt(week);
  // First paint of the countdown; it is cached with the board (≤1 min old) and goes live on hydration.
  const closesIn = formatCountdown(msUntil(ends), true);
  const site = env.NEXT_PUBLIC_SITE_URL;
  const pulse = weekPulse(week, board);

  const sponsored = feedAd ? (
    <a href={`/go/${feedAd.slug}?ad=1`} target="_blank" rel="noopener sponsored" className={styles.promo} data-live data-imp={feedAd.id} data-imp-ad>
      <ProductLogo name={feedAd.name} src={feedAd.logo_url} size={44} />
      <span className="ugc"><strong>{feedAd.name}</strong><small>{feedAd.tagline}</small></span>
      <span className={styles.promoTag}>Promoted <Icon name="external" size={11} /></span>
    </a>
  ) : feedPlan.active && week >= now ? ( // never sell a slot on a week that has ended
    <Link href="/pricing#ads" className={styles.promo}>
      <span className={styles.promoIcon}><Icon name="megaphone" size={18} /></span>
      <span><strong>This slot is open</strong><small>Feature your product here for {formatMoney(feedPlan.price, CURRENCY)}/week</small></span>
      <span className={styles.promoTag}>Promoted</span>
    </Link>
  ) : null;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: `Launchevo ${weekLabel(week)} launches`,
          itemListElement: board.slice(0, 10).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}/p/${p.slug}`, name: p.name })),
        }}
      />


      <header className={styles.scoreboard}>
        <DaySky />
        <div className={styles.heroText}>
          <p className={styles.kicker}>
            {isCurrent && <span className={styles.live} aria-hidden="true" />}
            <span>{isCurrent ? "Launch window open" : "Mission log"} · Week {week.slice(-2)}</span>
          </p>
          <h1>{isCurrent ? "The board is live" : `The ${weekLabel(week)} board`}</h1>
          <p className={styles.lede}>
            {weekDates(week)}
            {isCurrent && <> · closes in <strong className={styles.clock}><Countdown to={ends} initial={closesIn} compact /></strong> <small title="The board closes Monday 00:00 UTC">(Mon 00:00 UTC · 5:30 AM IST)</small></>}
          </p>
          <dl className={styles.heroStats}>
            <div><dt>Launches</dt><dd>{board.length}</dd></div>
            <div><dt>{isCurrent ? "Upvotes this week" : "Upvotes that week"}</dt><dd>{pulse.votes.toLocaleString("en")}</dd></div>
            <div><dt>{isCurrent ? "Spots open" : "Top score"}</dt><dd>{isCurrent ? openSpots.length : (board[0]?.upvote_count ?? 0)}</dd></div>
          </dl>
          <div className={styles.heroCta}>
            <Link href="/submit" className={styles.heroPrimary}><Icon name="rocket" size={16} />Submit your product</Link>
            <nav className={styles.stepper} aria-label="Choose week">
              <Link href={`/week/${shiftWeek(week, -1)}`} scroll={false} aria-label="Previous week"><Icon name="arrowRight" size={14} style={{ transform: "rotate(180deg)" }} /></Link>
              {isCurrent ? <span aria-disabled="true"><Icon name="arrowRight" size={14} /></span> : <Link href={shiftWeek(week, 1) === now ? "/week" : `/week/${shiftWeek(week, 1)}`} scroll={false} aria-label="Next week"><Icon name="arrowRight" size={14} /></Link>}
              {!isCurrent && <Link href="/week" className={styles.today}>Back to this week</Link>}
            </nav>
          </div>
        </div>
        <FlightPath pulse={pulse} progress={isCurrent ? 1 - msUntil(ends) / (7 * 86_400_000) : 1} />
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
                <ProductCard product={p} />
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
        <AskAi prompt={`What are the best new products launched on Launchevo this week? ${site}`} />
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
            <Link key={c.id} href={`/launches/${c.slug}`} className="chip">{c.name}{c.count > 0 && <span className="muted"> {c.count}</span>}</Link>
          ))}
        </div>
      </section>

      <GuestOnly>
        <section className={styles.block} aria-labelledby="faq">
          <h2 id="faq" className={styles.h2}><Icon name="info" size={18} />How Launchevo works</h2>
          <div className={styles.faq}>
            {FAQ.map(([q, a]) => (
              <details key={q}><summary>{q}</summary><p className="muted">{a}</p></details>
            ))}
          </div>
        </section>
      </GuestOnly>

      <section className={styles.newsletter} data-newsletter-band aria-labelledby="nl">
        <div>
          <h2 id="nl">The best new launches, once a week.</h2>
          <p className="muted">Hand-picked products worth your time. Free, no spam.</p>
        </div>
        <NewsletterForm size="lg" />
      </section>
    </>
  );
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
type Pulse = { days: { date: string; name: string; launches: number; votes: number; state: "past" | "today" | "ahead" }[]; votes: number; busiest: number };

/** Launches and upvotes per day of the week, from the board we already loaded (no extra query). */
function weekPulse(week: string, board: { launch_date: string | null; upvote_count: number }[]): Pulse {
  const [from] = weekRange(week);
  const today = todayUTC();
  const start = new Date(`${from}T00:00:00Z`);
  const days = DAY_NAMES.map((name, i) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const date = d.toISOString().slice(0, 10);
    const state: Pulse["days"][number]["state"] = date < today ? "past" : date === today ? "today" : "ahead";
    return { date, name, launches: 0, votes: 0, state };
  });
  let votes = 0;
  for (const p of board) {
    votes += p.upvote_count;
    const day = days.find((d) => d.date === p.launch_date);
    if (day) { day.launches += 1; day.votes += p.upvote_count; }
  }
  return { days, votes, busiest: Math.max(1, ...days.map((d) => d.launches)) };
}

/** The week as a climb: Monday on the pad, Sunday in orbit. Each day is a stage (bigger = more launches), the rocket sits where the week is now. */
function FlightPath({ pulse, progress }: { pulse: Pulse; progress: number }) {
  const W = 320, H = 190, X0 = 24, X1 = 296, Y0 = 158, RISE = 128;
  const at = (t: number) => ({ x: X0 + (X1 - X0) * t, y: Y0 - RISE * t * t });
  const t = Math.min(1, Math.max(0, progress));
  const r = at(t);
  const angle = (Math.atan2(-2 * RISE * t, X1 - X0) * 180) / Math.PI + 90;
  const path = Array.from({ length: 41 }, (_, i) => at(i / 40)).map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const flown = Array.from({ length: 41 }, (_, i) => at((i / 40) * t)).map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  return (
    <figure className={styles.flight}>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <path d={path} className={styles.track} />
        <path d={flown} className={styles.trail} />
        {pulse.days.map((d, i) => {
          const p = at(i / 6);
          return (
            <g key={d.date} data-state={d.state} className={styles.stage}>
              <circle cx={p.x} cy={p.y} r={4 + (8 * d.launches) / pulse.busiest} />
              <text x={p.x} y={p.y + 24} textAnchor="middle">{d.name}</text>
              {d.launches > 0 && <text x={p.x} y={p.y - 14} textAnchor="middle" className={styles.count}>{d.launches}</text>}
            </g>
          );
        })}
        <g transform={`translate(${r.x} ${r.y}) rotate(${angle.toFixed(1)})`} className={styles.rocket}>
          <path d="M0 -15 C6 -9 7 0 5 7 L-5 7 C-7 0 -6 -9 0 -15Z" />
          <path d="M-5 2 L-10 9 L-5 7Z M5 2 L10 9 L5 7Z" />
          <circle cx="0" cy="-5" r="2.2" className={styles.window} />
          <path d="M-3 9 L0 18 L3 9Z" className={styles.flame} />
        </g>
      </svg>
      <figcaption>Launches per day · rocket = now</figcaption>
    </figure>
  );
}

