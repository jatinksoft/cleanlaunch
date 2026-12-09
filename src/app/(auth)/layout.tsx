import styles from "./auth.module.css";
import Link from "next/link";
import { Icon } from "@/components/icon";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell} data-bare>
      <aside className={styles.panel} aria-hidden="true">
        <div className={styles.panelGlow} />
        <div className={styles.panelContent}>
          <p className={styles.kicker}>For makers &amp; early adopters</p>
          <h2>Where great products get their first 1,000 fans.</h2>
          <ul className={styles.points}>
            <li><span><Icon name="rocket" size={18} /></span> Launch and get real feedback on day one</li>
            <li><span><Icon name="flame" size={18} /></span> Discover tools before everyone else</li>
            <li><span><Icon name="trophy" size={18} /></span> Win the weekly board and earn a badge</li>
          </ul>
          <div className={styles.quote}>
            <p>Free to join. No credit card. Launch your first product in under 5 minutes.</p>
          </div>
        </div>
      </aside>
      <div className={styles.formSide}>
        <Link href="/" className={styles.brand} aria-label="CleanLaunch home">
          <span className={styles.brandMark} aria-hidden="true" />
          CleanLaunch
        </Link>
        <div className={styles.card}>{children}</div>
      </div>
    </div>
  );
}
