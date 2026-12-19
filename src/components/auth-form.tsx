"use client";

import { useActionState, useEffect, useState } from "react";
import type { FormState } from "@/app/(auth)/actions";
import styles from "./auth-form.module.css";

type Field = {
  name: string;
  label: string;
  type: "text" | "email" | "password";
  autoComplete: string;
  placeholder?: string;
  hint?: string;
};

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  fields: Field[];
  submitLabel: string;
  pendingLabel?: string;
  hidden?: Record<string, string>;
};

export function AuthForm({ action, fields, submitLabel, pendingLabel = "Please wait…", hidden }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  // Same-origin path only (the server already ran it through safeRedirect).
  useEffect(() => {
    if (state.redirectTo?.startsWith("/") && !state.redirectTo.startsWith("//")) window.location.assign(state.redirectTo);
  }, [state.redirectTo]);

  return (
    <form action={formAction} className={styles.form} noValidate>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}

      {fields.map((f) => (
        <FieldInput key={f.name} field={f} error={state.fieldErrors?.[f.name]?.[0]} />
      ))}

      {state.error && <p role="alert" className={styles.alertError}>{state.error}</p>}
      {state.success && <p role="status" className={styles.alertSuccess}>{state.success}</p>}

      <button type="submit" className="btn btn-primary btn-block" disabled={pending || Boolean(state.redirectTo)} aria-busy={pending}>
        {(pending || state.redirectTo) && <span className={styles.spinner} aria-hidden="true" />}
        {pending || state.redirectTo ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}

function FieldInput({ field: f, error }: { field: Field; error?: string }) {
  const [reveal, setReveal] = useState(false);
  const isPassword = f.type === "password";
  const describedBy = error ? `${f.name}-error` : f.hint ? `${f.name}-hint` : undefined;

  return (
    <div className={styles.field}>
      <label htmlFor={f.name}>{f.label}</label>
      <div className={styles.inputWrap}>
        <input
          id={f.name}
          name={f.name}
          type={isPassword && reveal ? "text" : f.type}
          autoComplete={f.autoComplete}
          placeholder={f.placeholder}
          required
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
        />
        {isPassword && (
          <button
            type="button"
            className={styles.reveal}
            onClick={() => setReveal((r) => !r)}
            aria-label={reveal ? "Hide password" : "Show password"}
            aria-pressed={reveal}
          >
            {reveal ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${f.name}-error`} className={styles.error}>{error}</p>
      ) : (
        f.hint && <p id={`${f.name}-hint`} className={styles.hint}>{f.hint}</p>
      )}
    </div>
  );
}
