import { Suspense } from "react";
import Link from "next/link";
import { PendingBar } from "@/components/pending-bar";
import { ThemeToggle } from "@/components/theme-toggle";
import { SearchPalette } from "@/components/search-palette";
import { HeaderUser } from "@/components/header-user";
import { getHeaderPulse } from "@/lib/pulse";
import styles from "./site-header.module.css";

/**
 * Static header: logo, nav, search and the cached weekly pulse are part of the prerendered shell.
 * Only <HeaderUser> (auth, bell, avatar) is dynamic and streams in.
 */
export async function SiteHeader() {
  const pulse = await getHeaderPulse().catch(() => null);

  return (
    <header className={styles.header}>
      <div className={`container ${styles.inner}`}>
        <Link href="/" className={styles.logo}>
          <span className={styles.mark} aria-hidden="true" />
          CleanLaunch
        </Link>

        <nav className={styles.nav} aria-label="Main">
          <Link href="/launches">Launches<PendingBar /></Link>
          <Link href="/explore">Explore<PendingBar /></Link>
          <Link href="/pricing">Pricing<PendingBar /></Link>
        </nav>

        <div className={styles.searchSlot}>
          <SearchPalette className={styles.searchPill} pulse={pulse} />
        </div>

        <div className={styles.actions}>
          <ThemeToggle className={styles.iconBtn} />
          <Suspense fallback={<span className={styles.userSlot} aria-hidden="true" />}>
            <HeaderUser />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
