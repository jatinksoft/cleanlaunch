import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { OAuthButtons } from "@/components/oauth-buttons";
import { login } from "../actions";
import { safeRedirect } from "@/lib/safe-redirect";
import styles from "../auth.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

const ERRORS: Record<string, string> = {
  link: "That link is invalid or has expired. Request a new one below.",
  oauth: "Social sign-in failed. Please try again.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeRedirect(sp.next);
  const errorKey = typeof sp.error === "string" ? sp.error : undefined;

  return (
    <>
      <div className={styles.head}>
        <h1>Welcome back</h1>
        <p className="muted">Log in to upvote, review and launch.</p>
      </div>

      {errorKey && ERRORS[errorKey] && <p role="alert" className={styles.banner}>{ERRORS[errorKey]}</p>}

      <OAuthButtons next={next} />
      <div className={styles.divider}>or continue with email</div>

      <AuthForm
        action={login}
        submitLabel="Log in"
        pendingLabel="Logging in…"
        hidden={{ next }}
        fields={[
          { name: "email", label: "Email", type: "email", autoComplete: "email", placeholder: "you@company.com" },
          { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
        ]}
      />

      <p className={styles.footer}>
        <Link href="/forgot-password">Forgot password?</Link>
      </p>
      <p className={styles.footer}>
        New to Launchevo? <Link href={typeof sp.next === "string" ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}>Create an account</Link>
      </p>
    </>
  );
}
