"use client";

import { useActionState, useEffect, useState } from "react";
import { resendConfirmation, type FormState } from "../actions";

const COOLDOWN_SECONDS = 60; // matches Supabase's default per-email rate limit

export function ResendButton() {
  const [cooldown, setCooldown] = useState(0);
  const [state, action, pending] = useActionState<FormState>(async () => {
    const result = await resendConfirmation();
    if (result.success) setCooldown(COOLDOWN_SECONDS); // start cooldown after a successful send
    return result;
  }, {});

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  return (
    <form action={action} style={{ display: "grid", gap: "var(--space-3)" }}>
      <button className="btn btn-ghost btn-block" disabled={pending || cooldown > 0}>
        {pending ? "Sending…" : cooldown > 0 ? `Resend available in ${cooldown}s` : "Resend confirmation email"}
      </button>
      <p aria-live="polite" style={{ fontSize: "var(--text-sm)", color: state.error ? "var(--danger)" : "var(--success)" }}>
        {state.error ?? state.success}
      </p>
    </form>
  );
}
