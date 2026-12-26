"use client";

import { useActionState, useState } from "react";
import { updateKitOffer, type PlanState } from "@/app/admin/actions";
import { Icon } from "@/components/icon";
import { formatMoney } from "@/lib/format";
import { CURRENCY, LIMITS } from "@/lib/pricing";
import styles from "@/components/console.module.css";

export function KitForm({ paid, price: cents }: { paid: boolean; price: number }) {
  const [state, action, pending] = useActionState<PlanState, FormData>(updateKitOffer, {});
  const [on, setOn] = useState(paid);
  const [price, setPrice] = useState(String(cents / 100));
  const next = Math.round(Number(price) * 100);
  const valid = Number.isFinite(next) && next >= LIMITS.minPrice && next <= LIMITS.maxPrice;

  return (
    <form action={action} style={{ display: "grid", gap: "var(--space-4)" }}>
      <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
        <input type="radio" name="paid" value="0" checked={!on} onChange={() => setOn(false)} />
        <span><strong>Free</strong><br /><small className="muted">Everyone gets the full fix list and all files.</small></span>
      </label>
      <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
        <input type="radio" name="paid" value="1" checked={on} onChange={() => setOn(true)} />
        <span><strong>Paid</strong><br /><small className="muted">The score and first 5 fixes stay free. The full fix list and the files open after one payment per website. The separate tools stay free.</small></span>
      </label>
      <div className="field" style={{ maxWidth: 260 }}>
        <label htmlFor="kit-price">Price per website ({CURRENCY})</label>
        <input id="kit-price" className="input" name="price" type="number" inputMode="decimal" min={LIMITS.minPrice / 100} max={LIMITS.maxPrice / 100} step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={!valid || undefined} />
        <small>{valid ? `${on ? "Buyers pay" : "Not charged while free. Buyers would pay"} ${formatMoney(next, CURRENCY)}` : `Between ${formatMoney(LIMITS.minPrice, CURRENCY)} and ${formatMoney(LIMITS.maxPrice, CURRENCY)}`}</small>
      </div>
      <footer className={styles.planFoot}>
        {state.error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{state.error}</p>}
        {state.ok && <p role="status" className="with-icon" style={{ color: "var(--success)", fontSize: "var(--text-sm)" }}><Icon name="check" size={14} />Saved. Live within a minute.</p>}
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending || !valid}>{pending ? "Saving…" : "Save"}</button>
      </footer>
    </form>
  );
}
