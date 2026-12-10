import Link from "next/link";
import { getUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { getCategoriesWithCounts, getPublicStats, getUpcoming } from "@/lib/home";
import { getActiveAd, getLastWeeksBest, getWeekBoard } from "@/lib/promo";
import { currentWeek } from "@/lib/weeks";
import { CURRENCY } from "@/lib/pricing";
import { getPricing } from "@/lib/plans";
import { formatMoney } from "@/lib/format";
import { Icon } from "@/components/icon";
import { ShellNav, type ShellLink } from "@/components/shell-nav";
import { ProductLogo } from "@/components/product-logo";
import styles from "./app-shell.module.css";

/**
 * Three-column layout for browsing pages: left = navigation + categories,
 * centre = content, right = sponsor + hall of fame. Below 1200px the left
 * column hides (header nav takes over); below 960px it is one column.
 */
export async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  // One parallel round; every public query here is tag-cached.
  const [role, ad, best, cats, live, pricing, stats, upcoming] = await Promise.all([
    user ? getProfileRole(user.id).then((r) => r?.role) : Promise.resolve(undefined),
    getActiveAd("sidebar"),
    getLastWeeksBest().catch(() => []),
    getCategoriesWithCounts().catch(() => []),
    getWeekBoard(currentWeek(), 50).catch(() => []),
    getPricing(),
    getPublicStats().catch(() => null),
    getUpcoming(4).catch(() => []),
  ]);
  const sidebarPlan = pricing.ads.sidebar;
  // Real listed products orbit the logo (this week's board first, then last week's best).
  const orbiters = [...live, ...best].filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i).slice(0, 5);
  const topCats = [...cats].sort((a, b) => b.count - a.count).filter((c) => c.count > 0).slice(0, 6);

  const explore: ShellLink[] = [
    { href: "/", label: "This week", icon: "flame", badge: live.length || undefined },
    { href: "/launches", label: "All launches", icon: "rocket" },
    { href: "/explore", label: "Explore", icon: "compass" },
    { href: "/pricing", label: "Pricing", icon: "tag" },
  ];
  const workspace: ShellLink[] = [
    { href: "/dashboard", label: "Dashboard", icon: "chart" },
    { href: "/dashboard/products", label: "My products", icon: "box" },
    { href: "/dashboard/notifications", label: "Notifications", icon: "bell" },
    ...(role === "admin" ? [{ href: "/admin", label: "Admin console", icon: "shield" as const }] : []),
  ];

  return (
    <div className={`container ${styles.shell}`} data-shell>
      <aside className={styles.left} aria-label="Site navigation">
        <Link href="/submit" className={`btn btn-primary btn-block ${styles.launchBtn}`}><Icon name="plus" size={16} />Launch a product</Link>
        <ShellNav title="Discover" items={explore} className={styles.nav} />
        {user && <ShellNav title="Workspace" items={workspace} className={styles.nav} />}
        {topCats.length > 0 && (
          <nav className={styles.nav} aria-label="Top categories">
            <p>Top categories</p>
            {topCats.map((c) => (
              <Link key={c.id} href={`/launches?category=${c.slug}`}><span className={styles.hash}>#</span><span>{c.name}</span><em>{c.count}</em></Link>
            ))}
          </nav>
        )}
        {best.length > 0 && (
          <section className={styles.best}>
            <h2>Hall of fame <span>last week</span></h2>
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
        <p className={styles.kbd}>Press <kbd>/</kbd> to search</p>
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


        {!user && (
          <div className={styles.join}>
            <strong>Built something?</strong>
            <p className="muted">Create a free account to launch, upvote and review.</p>
            <Link href="/signup" className="btn btn-primary btn-sm btn-block">Create account</Link>
          </div>
        )}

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
