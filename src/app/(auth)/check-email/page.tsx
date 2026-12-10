import type { Metadata } from "next";
import Link from "next/link";
import { readPendingEmail, maskEmail } from "@/lib/pending-email";
import { ResendButton } from "./resend-button";
import styles from "../auth.module.css";
import { Icon } from "@/components/icon";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Check your email", robots: { index: false } };

export default async function CheckEmailPage({ searchParams }: PageProps<"/check-email">) {
  const sp = await searchParams;
  const email = await readPendingEmail();
  const unconfirmed = sp.reason === "unconfirmed";

  return (
    <>
      <div className={styles.iconBadge} aria-hidden="true"><Icon name="mail" size={26} /></div>
      <div className={styles.head}>
        <h1>{unconfirmed ? "Confirm your email first" : "Check your inbox"}</h1>
        <p className="muted">
          We sent a confirmation link to{" "}
          <strong style={{ color: "var(--text)" }}>{email ? maskEmail(email) : "your email"}</strong>. Click it to
          activate your account.
        </p>
      </div>

      <ol className={styles.steps}>
        <li>Open the email from CleanLaunch</li>
        <li>Click <strong>Confirm email address</strong></li>
        <li>You&apos;ll land on your dashboard, signed in</li>
      </ol>

      {email ? (
        <ResendButton />
      ) : (
        <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
          Didn&apos;t get it? <Link href="/login" style={{ color: "var(--brand)" }}>Log in</Link> again to request a new link.
        </p>
      )}

      <p className={styles.footer}>
        Can&apos;t find it? Check spam or promotions. Wrong email? <Link href="/signup">Sign up again</Link>
      </p>
    </>
  );
}
