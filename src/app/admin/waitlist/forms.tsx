"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { savePrelaunch, sendLaunchEmails, type WaitlistAdminState } from "./actions";

/** datetime-local works in the admin's local time; the server gets an exact ISO instant. */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function PrelaunchForm({ prelaunch, launchAt }: { prelaunch: boolean; launchAt: string | null }) {
  const [state, action, pending] = useActionState<WaitlistAdminState, FormData>(savePrelaunch, {});
  const hydrated = useSyncExternalStore(noop, () => true, () => false);

  return (
    <form action={action} style={{ display: "grid", gap: "var(--space-4)" }}>
      <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
        <input type="radio" name="prelaunch" value="0" defaultChecked={!prelaunch} />
        <span><strong>Site is live</strong><br /><small className="muted">Everyone sees the full site. /launch sends visitors to the home page.</small></span>
      </label>
      <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
        <input type="radio" name="prelaunch" value="1" defaultChecked={prelaunch} />
        <span><strong>Pre-launch mode</strong><br /><small className="muted">Visitors only see the landing page with the countdown and waitlist. Admins who are logged in still see the full site, so you can test before launch.</small></span>
      </label>
      <label className="field" style={{ maxWidth: 320 }}>
        <span>Launch date &amp; time (your local time)</span>
        {hydrated ? <DateField launchAt={launchAt} /> : <input className="input" type="datetime-local" disabled aria-hidden="true" />}
        <small className="muted">Drives the countdown. Leave empty to show &ldquo;coming soon&rdquo;.</small>
      </label>
      <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
        <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        {state.ok && <span role="status" className="muted">{state.ok}</span>}
        {state.error && <span role="alert" style={{ color: "var(--danger)" }}>{state.error}</span>}
      </div>
    </form>
  );
}

const noop = () => () => {};

/** Rendered in the browser only: the local-time value depends on the admin's timezone. */
function DateField({ launchAt }: { launchAt: string | null }) {
  const [local, setLocal] = useState(() => toLocalInput(launchAt));
  return (
    <>
      <input className="input" type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} />
      <input type="hidden" name="launch_at" value={local ? new Date(local).toISOString() : ""} />
    </>
  );
}

export function LaunchEmailForm({ pending: waiting }: { pending: number }) {
  const [state, action, pending] = useActionState<WaitlistAdminState, FormData>(sendLaunchEmails, {});
  return (
    <form action={action} style={{ display: "grid", gap: "var(--space-3)" }}>
      <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
        <input type="checkbox" name="confirm" value="yes" required />
        <span>Yes, email &ldquo;We&apos;re live&rdquo; to {waiting} confirmed {waiting === 1 ? "person" : "people"} now</span>
      </label>
      <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
        <button className="btn btn-primary btn-sm" disabled={pending || waiting === 0}>{pending ? "Sending…" : "Send launch email (200 per click)"}</button>
        {state.ok && <span role="status" className="muted">{state.ok}</span>}
        {state.error && <span role="alert" style={{ color: "var(--danger)" }}>{state.error}</span>}
      </div>
    </form>
  );
}
