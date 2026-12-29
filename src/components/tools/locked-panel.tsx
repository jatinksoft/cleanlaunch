"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { openRazorpay } from "@/components/razorpay-checkout";
import { formatMoney } from "@/lib/format";
import { CURRENCY } from "@/lib/pricing";
import { toWebUrl, type Closed, type Locked } from "@/lib/tools/checks";
import { confirmKitCheckout, startKitCheckout } from "./seo-kit-checkout";
import styles from "./tools.module.css";

type Props = {
  locked: Pick<Locked, "price" | "login" | "monthly"> & { /** No preview for this visitor: it needs an account, or this month's went to another website. */ closed?: "login" | NonNullable<Closed["used"]> };
  /** The address that was checked: the payment is for its website. */
  site: string;
  title: string;
  includes: string[];
  /** Query that brings the visitor back to this result. */
  query?: Record<string, string>;
};

/**
 * The locked part of a report. The blurred bars are drawn here and hold no data: the server never sent what is
 * locked, so removing the blur shows nothing. After login or payment the report is loaded again, now complete.
 */
export function LockedPanel({ locked, site, title, includes, query = { q: site } }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const host = toWebUrl(site)?.hostname.replace(/^www\./, "") ?? site;
  const { closed } = locked;
  const used = typeof closed === "object" ? closed : undefined;
  const price = formatMoney(locked.price, CURRENCY);
  const search = `?${new URLSearchParams(query)}`;
  const back = `?next=${encodeURIComponent(pathname + search)}`;
  const login = `/login${back}`;
  const reopen = () => { window.location.search = search; }; // reloads and runs the check again

  const stop = (message = "") => { setBusy(false); setError(message); };

  async function pay() {
    setError("");
    setBusy(true);
    try {
      const session = await startKitCheckout(site);
      if (!session.ok) {
        if (session.login) return router.push(login);
        if (session.owned) return reopen();
        return stop(session.error);
      }
      await openRazorpay(session, {
        onDismiss: () => stop(),
        onFail: stop,
        onSuccess: async (res) => {
          const out = await confirmKitCheckout(res).catch(() => ({ ok: false, error: "We couldn't confirm it yet. If you paid, your report opens within a minute: reload this page." }));
          if (out.ok) reopen();
          else stop(out.error);
        },
      });
    } catch {
      stop("Could not start checkout. Check your connection and retry.");
    }
  }

  return (
    <section className={`panel ${styles.locked}`} aria-label="Locked results">
      <div className={styles.lockedRows} aria-hidden="true">
        {["62%", "88%", "46%", "74%", "92%", "55%", "80%", "68%", "50%"].map((w, i) => <span key={i}><i /><b style={{ width: w }} /></span>)}
      </div>
      <div className={styles.lockedCard}>
        <Icon name="lock" size={24} />
        <h2>{title}</h2>
        <ul>{includes.map((x) => <li key={x}><Icon name="check" size={16} />{x}</li>)}</ul>
        <p className={styles.lockedPrint}>Open the full report on <span>www.launchevo.com{pathname}</span></p>
        {locked.login || closed === "login" ? (
          <>
            <Link href={login} className="btn btn-primary">{locked.login ? "Log in to see it all" : "Log in for your free preview"}</Link>
            <p className={styles.note}>{locked.login ? "It's free." : `You get a preview of one website a month for free. The full report is ${price} per website.`} New here? <Link href={`/signup${back}`} className={styles.textLink}>Create an account</Link></p>
          </>
        ) : (
          <>
            {locked.monthly && <p className={styles.note}>This is your free preview of the month. Until the next month it works for <span className="ugc">{host}</span> only.</p>}
            {used && <p className={styles.note}>You used this month&apos;s free preview for <span className="ugc">{used.host}</span>. The next one is ready on {new Date(used.next).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}.</p>}
            <button type="button" className="btn btn-primary" onClick={pay} disabled={busy}>{busy ? "Opening checkout…" : `Unlock for ${price}`}</button>
            <p className={styles.note}>One payment opens all our SEO tools for <span className="ugc">{host}</span> for good. <Link href="/refund-policy#seo" className={styles.textLink}>Refund policy</Link></p>
            <p className={styles.note}>Is it your own product? <Link href="/pricing" className={styles.textLink}>Launch it with Premium</Link> and its full reports are included.</p>
            {!locked.monthly && !used && <button type="button" className={styles.lockedLogin} onClick={() => router.push(login)}>Already paid? Log in</button>}
          </>
        )}
        {error && <p className={styles.error} role="alert"><Icon name="alert" size={16} />{error}</p>}
      </div>
    </section>
  );
}

/** In place of a report, when this visitor may not see any part of it. */
export function ClosedPanel({ closed, query }: { closed: Closed; query?: Record<string, string> }) {
  return (
    <LockedPanel
      locked={{ price: closed.price, closed: closed.used ?? "login" }} site={closed.site} query={query}
      title={closed.used ? "Open the full report" : "Your report starts here"}
      includes={["Every problem, sorted by importance, with how to fix it", "Better versions of your files, ready to copy", "The complete PDF"]}
    />
  );
}
