"use client";

import { useActionState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { joinWaitlist, type JoinState } from "./actions";
import styles from "./launch.module.css";

/** Email capture. Reads ?ref= (the friend who invited them) on the client so the page stays static. */
export function WaitlistForm({ id }: { id: string }) {
  const sp = useSearchParams();
  const ref = sp.get("ref") ?? "";
  const [state, action, pending] = useActionState<JoinState, FormData>(joinWaitlist, {});
  // Joined: the hero rocket lifts off (pure CSS, keyed on this attribute).
  useEffect(() => {
    if (!state.ok) return;
    const page = document.querySelector("[data-prelaunch]");
    page?.setAttribute("data-launched", "");
    if (id !== "lp-email") document.getElementById("lp-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [state.ok, id]);

  if (state.ok) {
    return (
      <div className={styles.done} role="status">
        <strong>🚀 Liftoff! Now check your inbox.</strong>
        <span>We sent a confirmation link. Click it to lock in your seat and get your invite link.</span>
      </div>
    );
  }
  return (
    <form action={action} className={styles.form}>
      <label htmlFor={id} className="sr-only">Email address</label>
      <input id={id} name="email" type="email" required autoComplete="email" inputMode="email" placeholder="you@company.com" maxLength={254} />
      <input type="hidden" name="ref" value={ref} />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" className={styles.hp} />
      <button type="submit" disabled={pending}>{pending ? "Saving…" : "Join the waitlist"}</button>
      {state.error && <p className={styles.formError} role="alert">{state.error}</p>}
      {ref && !state.error && <p className={styles.formNote}>A friend invited you. Joining also moves them up the line.</p>}
    </form>
  );
}

/** Notices from the confirm link (?joined=invalid|error). */
export function JoinNotice() {
  const joined = useSearchParams().get("joined");
  if (joined === "invalid") return <p className={styles.notice} role="alert">That confirmation link is invalid or expired. Join again below and we&apos;ll send a fresh one.</p>;
  if (joined === "error") return <p className={styles.notice} role="alert">Something went wrong confirming your spot. Please try the link again.</p>;
  return null;
}
