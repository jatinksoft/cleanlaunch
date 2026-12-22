"use client";

import { useActionState, useState } from "react";
import { deleteAccount } from "./actions";
import styles from "./settings.module.css";

/** Danger zone: the maker types their email, then the account and its data are deleted for good. */
export function DeleteAccount({ email }: { email: string }) {
  const [state, action, pending] = useActionState(deleteAccount, {});
  const [typed, setTyped] = useState("");
  return (
    <form action={action} style={{ display: "grid", gap: "var(--space-3)" }}>
      <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
        This deletes your profile, products, votes, comments and uploads. Payment and order records are kept without your name, as the law requires for invoices. It can&apos;t be undone. Download your data first if you want a copy.
      </p>
      <label className="field">
        <span>Type <strong>{email}</strong> to confirm</span>
        <input className="input" name="confirm" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>
      <div className={styles.row}>
        {state.error ? <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{state.error}</p> : <span />}
        <button className="btn btn-ghost btn-sm" style={{ color: "var(--danger)" }} disabled={pending || typed.trim().toLowerCase() !== email.toLowerCase()}>
          {pending ? "Deleting…" : "Delete my account"}
        </button>
      </div>
    </form>
  );
}
