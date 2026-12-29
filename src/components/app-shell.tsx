import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { TAGS } from "@/lib/cache-tags";
import { getCategoriesWithCounts, getPublicStats, getUpcoming } from "@/lib/home";
import { getActiveAd, getLastWeeksBest, getWeekBoard } from "@/lib/promo";
import { currentWeek } from "@/lib/weeks";
import { CURRENCY } from "@/lib/pricing";
import { getPricing } from "@/lib/plans";
import { formatMoney } from "@/lib/format";
import { Icon } from "@/components/icon";
import { ShellNav, type ShellItem } from "@/components/shell-nav";
import { WorkspaceNav } from "@/components/workspace-nav";
import { GuestOnly } from "@/components/viewer";
import { ProductLogo } from "@/components/product-logo";
import styles from "./app-shell.module.css";

/**
 * Everything the rails show, shared by every visitor: one cached entry, one parallel round on refresh.
 * Votes, approvals, ads and pricing edits expire it through their tags.
 */
async function getShellData() {
  "use cache";
  cacheTag(TAGS.board, TAGS.ads, TAGS.catalog, TAGS.pricing);
  cacheLife("board");
  const [ad, best, cats, live, pricing, stats, upcoming] = await Promise.all([
    getActiveAd("sidebar"),
    getLastWeeksBest().catch(() => ({ list: [], period: "last week" as const })),
    getCategoriesWithCounts().catch(() => []),
    getWeekBoard(currentWeek(), 50).catch(() => []),
    getPricing(),
    getPublicStats().catch(() => null),
    getUpcoming(4).catch(() => []),
  ]);
  return { ad, best: best.list, bestPeriod: best.period, cats, live, pricing, stats, upcoming };
}

/**
 * Three-column layout for browsing pages: left = navigation + categories,
 * centre = content, right = sponsor + hall of fame. Below 1200px the left
 * column hides (header nav takes over); below 960px it is one column.
 *
 * The rails come from cached, public data, so they are part of every page's prerendered shell.
 * Per-user parts (Workspace links, the join card) read the client viewer store.
 */
export async function AppShell({ children }: { children: React.ReactNode }) {
  const { ad, best, bestPeriod, cats, live, pricing, stats, upcoming } = await getShellData();
  const sidebarPlan = pricing.ads.sidebar;
  // Real listed products orbit the logo (this week's board first, then last week's best).
  const orbiters = [...live, ...best].filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i).slice(0, 5);
  const topCats = [...cats].sort((a, b) => b.count - a.count).filter((c) => c.count > 0).slice(0, 6);

  const explore: ShellItem[] = [
    { href: "/", label: "All launches", icon: "rocket" },
    { href: "/week", label: "This week", icon: "flame", badge: live.length || undefined },
    { href: "/explore", label: "Explore", icon: "compass" },
    { href: "/founders", label: "Founders", icon: "users" },
    { href: "/tools", label: "Free tools", icon: "wrench", section: true },
    { label: "Site reports", icon: "gauge", children: [{ href: "/seo", label: "SEO report" }, { href: "/ai-report", label: "AI report" }] },
    { href: "/directories", label: "Directories", icon: "satellite" },
    { href: "/investors", label: "Investors", icon: "wallet" },
    { href: "/pricing", label: "Pricing", icon: "tag" },
  ];

  return (
    <div className={`container ${styles.shell}`} data-shell>
      <aside className={styles.left} aria-label="Site navigation">
        <Link href="/submit" className={`btn btn-primary btn-block ${styles.launchBtn}`}><Icon name="plus" size={16} />Launch a product</Link>
        <ShellNav title="Discover" items={explore} className={styles.nav} />
        {topCats.length > 0 && (
          <nav className={styles.nav} aria-label="Top categories">
            <p>Top categories</p>
            {topCats.map((c) => (
              <Link key={c.id} href={`/launches/${c.slug}`}><span className={styles.hash}>#</span><span>{c.name}</span><em>{c.count}</em></Link>
            ))}
          </nav>
        )}
        <div className={styles.leftStick}>
        {best.length > 0 && (
          <section className={styles.best}>
            <h2>Hall of fame <span>{bestPeriod}</span></h2>
            <ol>
              {best.map((p, i) => (
                <li key={p.id}>
                  <Link href={`/p/${p.slug}`}>
                    <span className={styles.pos} data-rank={i + 1}>{i + 1}</span>
                    <ProductLogo name={p.name} src={p.logo_url} size={32} />
                    <span className="ugc"><strong>{p.name}</strong></span>
                    <span className={styles.votes}>{p.upvote_count} <Icon name="upvote" size={11} /></span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}
        {best.length === 0 && upcoming.length > 0 && <UpcomingList items={upcoming} />}
        {/* Signed-in links appear after the session loads; kept below the public lists so nothing above them shifts. */}
        <WorkspaceNav className={styles.nav} />
        <p className={styles.kbd}>Press <kbd>/</kbd> to search</p>
        </div>
      </aside>

      <div className={styles.main}>{children}</div>

      <aside className={styles.rail} aria-label="Sponsor and hall of fame">
        {ad ? (
          <a href={`/go/${ad.slug}?ad=1`} target="_blank" rel="noopener sponsored" className={styles.adCard} data-imp={ad.id} data-imp-ad>
            <span className={styles.tag}>Promoted</span>
            <div className={styles.adBody}>
              <ProductLogo name={ad.name} src={ad.logo_url} size={44} />
              <span className="ugc"><strong>{ad.name}</strong><small>{ad.tagline}</small></span>
            </div>
            <span className={styles.adCta}>Check it out <Icon name="external" size={12} /></span>
          </a>
        ) : sidebarPlan.active && (
          <Link href="/pricing#ads" className={styles.adEmpty}>
            <span className={styles.tag}>Sponsor slot · open</span>
            <strong>Put your product in front of early adopters</strong>
            <span className={styles.adCta}>{formatMoney(sidebarPlan.price, CURRENCY)} / week <Icon name="arrowRight" size={12} /></span>
          </Link>
        )}

        <GuestOnly defer>
          <div className={styles.join}>
            <strong>Built something?</strong>
            <p className="muted">Create a free account to launch, upvote and review.</p>
            <Link href="/signup" className="btn btn-primary btn-sm btn-block">Create account</Link>
          </div>
        </GuestOnly>

        <div className={styles.railStick}>
        {best.length > 0 && upcoming.length > 0 ? (
          <UpcomingList items={upcoming} />
        ) : (
          <Link href="/submit" className={styles.nextCta}>
            <span className="icon-tile" data-tone="warning" style={{ width: 40, height: 40 }}><Icon name="rocket" size={18} /></span>
            <span><strong>Your launch could be next</strong><small>Submit in two minutes. A human reviews it within 24 hours.</small></span>
            <Icon name="arrowRight" size={16} />
          </Link>
        )}

        {stats && (
          <dl className={styles.pulse}>
            <div><dt>Products</dt><dd>{stats.products}</dd></div>
            <div><dt>Members</dt><dd>{stats.members}</dd></div>
            <div><dt>Upvotes</dt><dd>{stats.upvotes}</dd></div>
          </dl>
        )}

        <nav className={styles.miniLinks} aria-label="More">
          <Link href="/pricing">Pricing</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/refund-policy">Refunds</Link>
          <a href="/llms.txt">llms.txt</a>
        </nav>
        <div className={styles.atom} aria-hidden>
          <i className={styles.glow} />
          {[0, 60, -60].map((deg, o) => (
            <div key={deg} className={styles.shell3} style={{ rotate: `${deg}deg` }}>
              {[0, 1].map((k) => {
                const i = o * 2 + k;
                if (o === 2 && k === 1) return null;
                const p = orbiters[i];
                return (
                  <span key={k} className={styles.electron} data-o={o} style={{ animationDelay: `${-k * 3.5 - o * 1.2}s` }}>
                    {p ? <span style={{ rotate: `${-deg}deg` }}><ProductLogo name={p.name} src={p.logo_url} size={26} /></span> : <b />}
                  </span>
                );
              })}
            </div>
          ))}
          <svg className={styles.core} viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="var(--brand)" /><path d="M16 6c4 3 6 7 6 11l-3 3h-6l-3-3c0-4 2-8 6-11z" fill="#fff" /><circle cx="16" cy="14" r="2" fill="var(--brand)" /><path d="M13 22l3 4 3-4z" fill="#c6ff3d" /></svg>
        </div>
        </div>
      </aside>
    </div>
  );
}

type Upcoming = Awaited<ReturnType<typeof getUpcoming>>;

/** Scheduled launches, soonest first. */
function UpcomingList({ items }: { items: Upcoming }) {
  return (
    <section className={styles.best}>
      <h2>Launching soon <span>scheduled</span></h2>
      <ol>
        {items.map((p) => (
          <li key={p.id}>
            <Link href={`/p/${p.slug}`}>
              <ProductLogo name={p.name} src={p.logo_url} size={28} />
              <span className="ugc"><strong>{p.name}</strong></span>
              <span className={styles.votes}>{new Date(`${p.launch_date}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
