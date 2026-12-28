"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { openRazorpay } from "@/components/razorpay-checkout";
import { formatMoney } from "@/lib/format";
import { CURRENCY } from "@/lib/pricing";
import { toWebUrl, type Locked } from "@/lib/tools/checks";
import { confirmKitCheckout, startKitCheckout } from "./seo-kit-checkout";
import styles from "./tools.module.css";

type Props = {
  locked: Locked;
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
  const search = `?${new URLSearchParams(query)}`;
  const back = `?next=${encodeURIComponent(pathname + search)}`;
  const login = `/login${back}`;
  const reopen = () => { window.location.search = search; }; // reloads and runs the check again

  async function pay() {
    setError("");
    setBusy(true);
    const stop = (message = "") => { setBusy(false); setError(message); };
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
        <p className={styles.lockedPrint}>Open the full report on www.launchevo.com{pathname}</p>
        {locked.login ? (
          <>
            <Link href={login} className="btn btn-primary">Log in to see it all</Link>
            <p className={styles.note}>It&apos;s free. New here? <Link href={`/signup${back}`} className={styles.textLink}>Create an account</Link></p>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-primary" onClick={pay} disabled={busy}>{busy ? "Opening checkout…" : `Unlock for ${formatMoney(locked.price, CURRENCY)}`}</button>
            <p className={styles.note}>One payment opens all our SEO tools for <span className="ugc">{host}</span>. <Link href="/terms#payments" className={styles.textLink}>Payment terms</Link></p>
            <button type="button" className={styles.lockedLogin} onClick={() => router.push(login)}>Already paid? Log in</button>
          </>
        )}
        {error && <p className={styles.error} role="alert"><Icon name="alert" size={16} />{error}</p>}
      </div>
    </section>
  );
}
