import Link from "next/link";
import { getUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { getUnreadCount } from "@/lib/dashboard";
import { initials } from "@/lib/format";
import { logout } from "@/app/(auth)/actions";
import { Icon } from "@/components/icon";
import { ThemeToggle } from "@/components/theme-toggle";
import { SearchShortcut } from "@/components/search-shortcut";
import styles from "./site-header.module.css";

export async function SiteHeader() {
  const user = await getUser();
  const [profile, unread] = user
    ? await Promise.all([getProfileRole(user.id), getUnreadCount(user.id)])
    : [null, 0];
  const name = profile?.full_name ?? user?.email ?? "";

  return (
    <header className={styles.header}>
      <div className={`container ${styles.inner}`}>
        <Link href="/" className={styles.logo}>
          <span className={styles.mark} aria-hidden="true" />
          CleanLaunch
        </Link>

        <nav className={styles.nav} aria-label="Main">
          <Link href="/launches">Launches</Link>
          <Link href="/explore">Explore</Link>
          <Link href="/pricing">Pricing</Link>
        </nav>

        <div className={styles.actions}>
          <SearchShortcut />
          <Link href="/search" className={styles.searchPill} aria-label="Search (Ctrl+K)">
            <Icon name="search" size={18} />
            <span>Search</span>
            <kbd>Ctrl K</kbd>
          </Link>
          <ThemeToggle className={styles.iconBtn} />
          {user ? (
            <>
              <Link
                href="/dashboard/notifications"
                className={styles.iconBtn}
                aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
              >
                <Icon name="bell" size={20} />
                {unread > 0 && <span className={styles.bellCount}>{unread > 9 ? "9+" : unread}</span>}
              </Link>
              <Link href="/submit" className="btn btn-primary btn-sm"><Icon name="plus" size={16} />Launch</Link>
              {/* <details> gives an accessible dropdown with zero JavaScript. */}
              <details className={styles.menu}>
                <summary aria-label="Account menu">
                  <span className={styles.avatar}>{initials(name)}</span>
                </summary>
                <div className={styles.dropdown}>
                  <div className={styles.who}>
                    <strong className="ugc">{profile?.full_name ?? "Your account"}</strong>
                    <span>{user.email}</span>
                  </div>
                  <Link href="/dashboard"><Icon name="chart" size={16} />Dashboard</Link>
                  <Link href="/dashboard/products"><Icon name="box" size={16} />My products</Link>
                  <Link href="/settings"><Icon name="settings" size={16} />Settings</Link>
                  {profile?.role === "admin" && <Link href="/admin"><Icon name="shield" size={16} />Admin console</Link>}
                  <form action={logout}>
                    <button type="submit"><Icon name="logout" size={16} />Log out</button>
                  </form>
                </div>
              </details>
            </>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
              <Link href="/signup" className="btn btn-primary btn-sm">Get started</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
