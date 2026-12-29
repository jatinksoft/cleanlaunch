import { Logo } from "@/components/brand-mark";
import Link from "next/link";
import { Suspense } from "react";
import { cacheLife } from "next/cache";
import { NewsletterForm } from "./newsletter-form";
import { COMPANY } from "@/lib/company";
import styles from "./site-footer.module.css";

/** The year, cached so the footer stays part of the prerendered shell. */
async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getUTCFullYear()}</>;
}

const COLUMNS: { title: string; links: [string, string][] }[] = [
  { title: "Product", links: [["/week", "This week"], ["/launches", "Launches"], ["/explore", "Explore"], ["/founders", "Founders"], ["/pricing", "Pricing"]] },
  { title: "Makers", links: [["/submit", "Launch a product"], ["/directories", "Directories"], ["/directories/autosubmit", "Done-for-you listing"], ["/tools", "Free tools"], ["/seo", "SEO report"], ["/ai-report", "AI report"], ["/investors", "Investors"]] },
  { title: "Company", links: [["/about", "About"], ["/faq", "FAQ"], ["/contact", "Contact"], ["/dashboard", "Dashboard"]] },
  { title: "Legal", links: [["/terms", "Terms"], ["/privacy", "Privacy"], ["/refund-policy", "Refunds"], ["/shipping-policy", "Delivery"]] },
];

/** Night panel with the big fading wordmark, matching the launch page footer. */
export function SiteFooter() {
  return (
    <footer className={`container ${styles.wrap}`}>
      <div className={styles.footer}>
        <div className={styles.top}>
          <div className={styles.brand}>
            <Link href="/" className={styles.logo} aria-label="Launchevo home"><Logo /></Link>
            <p className={styles.tagline}>Launch. Evolve. Grow. The startup launch &amp; growth platform.</p>
            <p className={styles.nlLabel}>Get the best new launches in your inbox.</p>
            <Suspense fallback={<div className={styles.nlSkeleton} aria-hidden="true" />}>
              <NewsletterForm />
            </Suspense>
          </div>
          <nav className={styles.cols} aria-label="Footer">
            {COLUMNS.map((c) => (
              <div key={c.title}>
                <h3>{c.title}</h3>
                {c.links.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
              </div>
            ))}
          </nav>
        </div>
        <p className={styles.wordmark} aria-hidden="true">Launchevo</p>
        <div className={styles.bottom}>
          <span>© <CopyrightYear /> Launchevo, a {COMPANY.name} product. Built for makers who ship.</span>
          <a href="#main">Back to top ↑</a>
        </div>
      </div>
    </footer>
  );
}
