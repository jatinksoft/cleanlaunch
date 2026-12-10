import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { requireUser } from "@/lib/auth";
import { resetPassword } from "../actions";
import styles from "../auth.module.css";
import { Icon } from "@/components/icon";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Set new password", robots: { index: false } };

export default async function ResetPasswordPage() {
  // The recovery link creates a session via /auth/confirm; without it this page is useless.
  await requireUser("/forgot-password");

  return (
    <>
      <div className={styles.iconBadge} aria-hidden="true"><Icon name="lock" size={26} /></div>
      <div className={styles.head}>
        <h1>Choose a new password</h1>
        <p className="muted">Make it strong. You&apos;ll be signed in right after.</p>
      </div>
      <AuthForm
        action={resetPassword}
        submitLabel="Update password"
        pendingLabel="Updating…"
        fields={[
          {
            name: "password",
            label: "New password",
            type: "password",
            autoComplete: "new-password",
            hint: "8+ characters with uppercase, lowercase and a number.",
          },
        ]}
      />
    </>
  );
}
