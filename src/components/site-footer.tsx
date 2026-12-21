import Link from "next/link";
import { Suspense } from "react";
import { cacheLife } from "next/cache";
import { NewsletterForm } from "./newsletter-form";
import styles from "./site-footer.module.css";

/** The year, cached so the footer stays part of the prerendered shell. */
async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getUTCFullYear()}</>;
}

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.brand}>
          <strong>CleanLaunch</strong>
          <p className="muted">Launch, discover &amp; get discovered.</p>
          <p className={styles.nlLabel}>Get the best new launches in your inbox.</p>
          <Suspense fallback={<div className={styles.nlSkeleton} aria-hidden="true" />}>
            <NewsletterForm />
          </Suspense>
        </div>
        <nav className={styles.cols} aria-label="Footer">
          <div>
            <h3>Discover</h3>
            <Link href="/launches">Launches</Link>
            <Link href="/explore">Explore</Link>
            <Link href="/pricing">Pricing</Link>
          </div>
          <div>
            <h3>Makers</h3>
            <Link href="/submit">Launch a product</Link>
            <Link href="/tools">Free tools</Link>
            <Link href="/directories">Directories</Link>
            <Link href="/investors">Investors</Link>
            <Link href="/dashboard">Dashboard</Link>
          </div>
          <div>
            <h3>Legal</h3>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
          </div>
        </nav>
      </div>
      <div className={`container ${styles.bottom}`}>© <CopyrightYear /> CleanLaunch</div>
    </footer>
  );
}