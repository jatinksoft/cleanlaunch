"use client";

import { useActionState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { joinWaitlist, type JoinState } from "./actions";
import { CopyButton } from "@/components/copy-button";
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
    const link = state.invite;
    const text = "I just grabbed a seat on Launchevo, the new weekly launchpad for makers. Join with my link:";
    return (
      <div className={styles.done} role="status" data-invite>
        <strong>🚀 Liftoff! Now check your inbox.</strong>
        <span>Click the confirmation link we sent to lock in your seat.</span>
        {link && (
          <div className={styles.inviteBox}>
            <small>Your invite link: every friend who joins with it moves you up the line</small>
            <div className={styles.inviteRow}>
              <code>{link}</code>
              <CopyButton text={link} label="Copy" />
            </div>
            <div className={styles.inviteShare}>
              <a href={`https://x.com/intent/post?${new URLSearchParams({ text, url: link })}`} target="_blank" rel="noopener noreferrer">X</a>
              <a href={`https://wa.me/?${new URLSearchParams({ text: `${text} ${link}` })}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <a href={`https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: link })}`} target="_blank" rel="noopener noreferrer">LinkedIn</a>
            </div>
          </div>
        )}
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
