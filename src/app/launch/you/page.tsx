import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@/lib/site-settings";
import { getWaitlistStatus, inviteUrl, verifyStatus } from "@/lib/waitlist";
import { CopyButton } from "@/components/copy-button";
import { DaySky } from "@/components/day-sky";
import { Icon } from "@/components/icon";
import { Countdown } from "../countdown";
import base from "../launch.module.css";
import styles from "./you.module.css";

// Personal page behind a signed link: rendered per request, never indexed.
export const instant = false;
export const metadata: Metadata = { title: "Your seat", robots: { index: false, follow: false } };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function YourSeatPage({ searchParams }: { searchParams: Search }) {
  return (
    <div className={base.page} data-prelaunch>
      <section className={`${base.hero} ${styles.hero}`} aria-labelledby="seat-title">
        <DaySky />
        <div className={base.top}>
          <Link href="/launch" className={base.logo}><span className={base.mark} aria-hidden="true" />CleanLaunch</Link>
        </div>
        <Suspense fallback={<div className={styles.loading} aria-hidden="true" />}>
          <Seat searchParams={searchParams} />
        </Suspense>
      </section>
    </div>
  );
}

async function Seat({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const code = typeof sp.c === "string" ? sp.c : "";
  const token = typeof sp.t === "string" ? sp.t : "";
  if (!verifyStatus(code, token)) return <Invalid />;
  const [status, { launchAt }] = await Promise.all([getWaitlistStatus(code), getSiteSettings()]);
  if (!status?.confirmed) return <Invalid />;

  const link = inviteUrl(code);
  const text = "I just grabbed a seat on CleanLaunch, the new weekly launchpad for makers. Join the waitlist with my link:";
  const share = [
    { label: "X", href: `https://x.com/intent/post?${new URLSearchParams({ text, url: link })}` },
    { label: "WhatsApp", href: `https://wa.me/?${new URLSearchParams({ text: `${text} ${link}` })}` },
    { label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: link })}` },
    { label: "Email", href: `mailto:?${new URLSearchParams({ subject: "Join me on CleanLaunch", body: `${text}\n${link}` }).toString().replace(/\+/g, "%20")}` },
  ];

  return (
    <div className={styles.grid}>
      <div className={styles.seatCard}>
        <p className={base.kicker}><span className={base.pulse} aria-hidden="true" />Seat confirmed</p>
        <h1 id="seat-title">You&apos;re <span>#{status.position}</span> in line</h1>
        <p className={base.lede}>Out of {status.total} confirmed {status.total === 1 ? "seat" : "seats"}. We&apos;ll email you the moment CleanLaunch goes live.</p>
        <dl className={styles.stats}>
          <div><dt>Your seat</dt><dd>#{status.position}</dd></div>
          <div><dt>Friends joined</dt><dd>{status.referrals}</dd></div>
          <div><dt>On the list</dt><dd>{status.total}</dd></div>
        </dl>
        <Countdown launchAt={launchAt} />
      </div>

      <div className={styles.invite}>
        <h2><Icon name="users" size={18} />Bring your crew</h2>
        <p>Every friend who joins with your link and confirms moves you up the line.</p>
        <div className={styles.link}>
          <code>{link}</code>
          <CopyButton text={link} label="Copy link" />
        </div>
        <div className={styles.share}>
          {share.map((s) => <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a>)}
        </div>
        <p className={styles.tip}>Tip: keep the welcome email. Its button always brings you back here.</p>
      </div>
    </div>
  );
}

function Invalid() {
  return (
    <div className={styles.seatCard}>
      <h1 id="seat-title">This link doesn&apos;t work</h1>
      <p className={base.lede}>It may be incomplete, or the email isn&apos;t confirmed yet. Check your inbox for the confirmation email, or join again.</p>
      <Link href="/launch" className={styles.back}><Icon name="arrowLeft" size={14} />Back to the waitlist</Link>
    </div>
  );
}
