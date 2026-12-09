import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { OAuthButtons } from "@/components/oauth-buttons";
import { signup } from "../actions";
import styles from "../auth.module.css";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <>
      <div className={styles.head}>
        <h1>Create your account</h1>
        <p className="muted">Join makers and early adopters. It&apos;s free.</p>
      </div>

      <OAuthButtons next="/welcome" />
      <div className={styles.divider}>or sign up with email</div>

      <AuthForm
        action={signup}
        submitLabel="Create account"
        pendingLabel="Creating account…"
        fields={[
          { name: "name", label: "Full name", type: "text", autoComplete: "name", placeholder: "Jane Doe" },
          { name: "email", label: "Email", type: "email", autoComplete: "email", placeholder: "you@company.com" },
          {
            name: "password",
            label: "Password",
            type: "password",
            autoComplete: "new-password",
            hint: "8+ characters with uppercase, lowercase and a number.",
          },
        ]}
      />

      <p className={styles.legal}>
        By creating an account you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.
      </p>
      <p className={styles.footer}>
        Already have an account? <Link href="/login">Log in</Link>
      </p>
    </>
  );
}
