import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { forgotPassword } from "../actions";
import styles from "../auth.module.css";
import { Icon } from "@/components/icon";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <>
      <div className={styles.iconBadge} aria-hidden="true"><Icon name="key" size={26} /></div>
      <div className={styles.head}>
        <h1>Forgot your password?</h1>
        <p className="muted">Enter your email and we&apos;ll send you a secure link to reset it.</p>
      </div>
      <AuthForm
        action={forgotPassword}
        submitLabel="Send reset link"
        pendingLabel="Sending…"
        fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email", placeholder: "you@company.com" }]}
      />
      <p className={styles.footer}><Link href="/login">← Back to log in</Link></p>
    </>
  );
}
