import { cookies } from "next/headers";
import { connection } from "next/server";
import Link from "next/link";
import { Logo } from "@/components/brand-mark";
import { PREVIEW_COOKIE, hasValidPreview, isPrelaunch } from "@/lib/prelaunch-gate";
import styles from "./prelaunch-chrome.module.css";

const LINKS: [string, string][] = [["/about", "About"], ["/faq", "FAQ"], ["/contact", "Contact"], ["/privacy", "Privacy"], ["/terms", "Terms"], ["/refund-policy", "Refunds"], ["/shipping-policy", "Delivery"]];

/**
 * Pages that stay open during pre-launch (About, FAQ, Contact, policies) would otherwise show the
 * full site header and footer, whose links (log in, launches, tools…) all bounce back to /launch.
 * While pre-launch is on, this swaps that chrome for a slim bar and footer that lead back to the
 * waitlist. Admins previewing the site keep the normal chrome. Streams in, so the page stays static.
 */
export async function PrelaunchChrome() {
  await connection(); // first: the flag read uses the clock, so none of this may be prerendered
  const jar = await cookies();
  const on = await isPrelaunch();
  if (!on || (await hasValidPreview(jar.get(PREVIEW_COOKIE)?.value))) return null;
  return (
    <>
      <div data-bare hidden />
      <div className={styles.bar}>
        <Link href="/launch" className={styles.logo} aria-label="Launchevo: back to the launch page"><Logo /></Link>
        <Link href="/launch" className={styles.back}>← Back to launch</Link>
      </div>
      <footer className={styles.foot}>
        <nav aria-label="Footer">
          <Link href="/launch#lp-email" className={styles.cta}>Join the waitlist</Link>
          {LINKS.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
        <p>© {new Date().getFullYear()} Launchevo · Launching soon</p>
      </footer>
    </>
  );
}
