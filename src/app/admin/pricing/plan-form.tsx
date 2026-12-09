"use client";

import { useActionState, useState } from "react";
import { updatePlan, type PlanState } from "@/app/admin/actions";
import type { PlanRow } from "@/lib/plans";
import { CURRENCY, LIMITS, adTotal, type AdPlan } from "@/lib/pricing";
import { formatMoney } from "@/lib/format";
import { Icon } from "@/components/icon";
import styles from "@/components/console.module.css";

const TITLE: Record<PlanRow["kind"], string> = { premium: "Premium listing", ad_feed: "Feed ad", ad_sidebar: "Sidebar ad" };

export function PlanForm({ plan, updatedAgo }: { plan: PlanRow; updatedAgo: string | null }) {
  const [state, action, pending] = useActionState<PlanState, FormData>(updatePlan, {});
  const isAd = plan.kind !== "premium";
  // Live preview of what a buyer will pay, so typos are caught before saving.
  const [price, setPrice] = useState(String(plan.price_cents / 100));
  const [maxWeeks, setMaxWeeks] = useState(String(plan.max_weeks ?? 6));
  const [minWeeks, setMinWeeks] = useState(String(plan.bundle_min_weeks ?? 4));
  const [off, setOff] = useState(String(plan.bundle_percent_off ?? 0));

  const cents = Math.round(Number(price) * 100);
  const valid = Number.isFinite(cents) && cents >= LIMITS.minPrice && cents <= LIMITS.maxPrice;
  const preview: AdPlan | null = isAd && valid
    ? { kind: plan.kind as AdPlan["kind"], name: "", blurb: "", perks: [], active: true, price: cents, maxWeeks: Number(maxWeeks), bundle: { minWeeks: Number(minWeeks), percentOff: Number(off) } }
    : null;

  return (
    <form action={action} className={`panel ${styles.planCard}`} data-paused={!plan.is_active || undefined}>
      <input type="hidden" name="kind" value={plan.kind} />
      <input type="hidden" name="updated_at" value={plan.updated_at ?? ""} />

      <header className={styles.planHead}>
        <div>
          <h2>{TITLE[plan.kind]}</h2>
          <small className="muted">{updatedAgo ? `Updated ${updatedAgo}` : "Never edited"}</small>
        </div>
        <label className={styles.toggle}>
          <input type="checkbox" name="active" defaultChecked={plan.is_active} />
          <span>On sale</span>
        </label>
      </header>

      <div className={styles.planGrid}>
        <div className="field">
          <label htmlFor={`${plan.kind}-price`}>Price ({CURRENCY}){isAd && " per week"}</label>
          <input id={`${plan.kind}-price`} className="input" name="price" type="number" inputMode="decimal" min={LIMITS.minPrice / 100} max={LIMITS.maxPrice / 100} step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={!valid || undefined} />
          <small>{valid ? `Shown as ${formatMoney(cents, CURRENCY)}` : `Between ${formatMoney(LIMITS.minPrice, CURRENCY)} and ${formatMoney(LIMITS.maxPrice, CURRENCY)}`}</small>
        </div>
        <div className="field">
          <label htmlFor={`${plan.kind}-name`}>Display name</label>
          <input id={`${plan.kind}-name`} className="input" name="name" defaultValue={plan.name} minLength={2} maxLength={40} required />
        </div>
      </div>

      {isAd && (
        <div className={styles.planGrid} data-cols="3">
          <div className="field">
            <label htmlFor={`${plan.kind}-max`}>Max weeks per booking</label>
            <input id={`${plan.kind}-max`} className="input" name="max_weeks" type="number" min={1} max={LIMITS.maxWeeks} step={1} required value={maxWeeks} onChange={(e) => setMaxWeeks(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={`${plan.kind}-min`}>Bundle from (weeks)</label>
            <input id={`${plan.kind}-min`} className="input" name="bundle_min_weeks" type="number" min={2} max={LIMITS.maxWeeks} step={1} required value={minWeeks} onChange={(e) => setMinWeeks(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={`${plan.kind}-off`}>Bundle discount (%)</label>
            <input id={`${plan.kind}-off`} className="input" name="bundle_percent_off" type="number" min={0} max={LIMITS.maxPercentOff} step={1} required value={off} onChange={(e) => setOff(e.target.value)} />
            <small>0 turns the bundle off.</small>
          </div>
        </div>
      )}
      {preview && (
        <p className={styles.planPreview}>
          <Icon name="info" size={14} />
          1 week {formatMoney(adTotal(preview, 1), CURRENCY)} · {preview.maxWeeks} weeks {formatMoney(adTotal(preview, preview.maxWeeks), CURRENCY)}
        </p>
      )}

      <div className="field">
        <label htmlFor={`${plan.kind}-blurb`}>Short description</label>
        <input id={`${plan.kind}-blurb`} className="input" name="blurb" defaultValue={plan.blurb} maxLength={160} />
      </div>
      <div className="field">
        <label htmlFor={`${plan.kind}-perks`}>Perks (one per line, max {LIMITS.maxPerks})</label>
        <textarea id={`${plan.kind}-perks`} className="input" name="perks" rows={4} defaultValue={plan.perks.join("\n")} />
      </div>

      <footer className={styles.planFoot}>
        {state.error && <p role="alert" className="error" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{state.error}</p>}
        {state.ok && <p role="status" className="with-icon" style={{ color: "var(--success)", fontSize: "var(--text-sm)" }}><Icon name="check" size={14} />Saved and live</p>}
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending || !valid}>{pending ? "Saving…" : "Save changes"}</button>
      </footer>
    </form>
  );
}
