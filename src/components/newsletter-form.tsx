"use client";

import { useActionState, useId } from "react";
import { subscribe } from "@/app/newsletter-actions";
import { Icon } from "@/components/icon";
import styles from "./site-footer.module.css";

/** `size="lg"`: one pill-shaped field with the button inside (for feature bands). */
export function NewsletterForm({ size = "sm" }: { size?: "sm" | "lg" }) {
  const [state, action, pending] = useActionState(subscribe, {});
  const id = useId();
  if (state.ok) {
    return <p className={styles.nlDone} role="status"><Icon name="check" size={18} />Almost done: check your inbox and confirm your email.</p>;
  }
  return (
    <form action={action} className={size === "lg" ? styles.nlLg : styles.nl}>
      <label htmlFor={id} className="sr-only">Email address</label>
      <input id={id} name="email" type="email" required maxLength={254} placeholder="you@company.com" className="input" autoComplete="email" />
      <input name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-9999px" }} />
      <button className={`btn btn-primary ${size === "lg" ? "" : "btn-sm"}`} disabled={pending}>{pending ? "Subscribing…" : "Subscribe"}</button>
      {state.error && <p className={styles.nlError} role="alert">{state.error}</p>}
    </form>
  );
}
