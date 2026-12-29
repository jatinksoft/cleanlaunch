"use client";

import { useActionState, useState } from "react";
import { updateKitOffer, type PlanState } from "@/app/admin/actions";
import { Icon } from "@/components/icon";
import { formatMoney } from "@/lib/format";
import { CURRENCY, LIMITS } from "@/lib/pricing";
import { isLocked, PAID_TOOLS, type PaidTool } from "@/lib/tools/paid";
import styles from "@/components/console.module.css";

export function KitForm({ tools, price: cents, monthly }: { tools: PaidTool[]; price: number; monthly?: boolean }) {
  const [state, action, pending] = useActionState<PlanState, FormData>(updateKitOffer, {});
  const [paid, setPaid] = useState(tools);
  const [price, setPrice] = useState(String(cents / 100));
  const next = Math.round(Number(price) * 100);
  const valid = Number.isFinite(next) && next >= LIMITS.minPrice && next <= LIMITS.maxPrice;

  return (
    <form action={action} style={{ display: "grid", gap: "var(--space-4)" }}>
      <fieldset style={{ display: "grid", gap: "var(--space-3)", margin: 0, padding: 0, border: 0 }}>
        <legend className="sr-only">Tools to charge for</legend>
        {(Object.keys(PAID_TOOLS) as PaidTool[]).map((slug) => {
          const t = PAID_TOOLS[slug];
          const implied = !paid.includes(slug) && isLocked(paid, slug);
          return (
            <label key={slug} style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
              <input type="checkbox" name="tools" value={slug} checked={paid.includes(slug) || implied} disabled={implied} onChange={(e) => setPaid(e.target.checked ? [...paid, slug] : paid.filter((p) => p !== slug))} />
              <span>
                <strong>{t.name}</strong>: {paid.includes(slug) || implied ? "paid" : "free, full report after login"}<br />
                <small className="muted">{implied ? "Locked too, because it contains the results of a tool you locked." : `When paid, visitors see the ${t.free}. Locked: ${t.locked}.`}</small>
              </span>
            </label>
          );
        })}
      </fieldset>
      {paid.includes("seo-growth-kit") && !paid.includes("ai-seo-kit") && <p className="notice" role="note">The AI SEO kit is still free and makes some of the same files. Lock it too if you want to sell them.</p>}
      {paid.includes("ai-seo-kit") && !paid.includes("ai-website-battle") && <p className="notice" role="note">The AI website battle is still free. It shows which points a website passes, but not how to fix them.</p>}
      {monthly === undefined ? <p className="muted">Run migration 0044 to limit previews to one website a month.</p> : (
        <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
          <input type="checkbox" name="monthly" defaultChecked={monthly} />
          <span>
            <strong>One free preview a month</strong><br />
            <small className="muted">Without a payment, a member sees the preview of one website a month, on the page and in the PDF. Visitors log in first. Switched off, previews have no limit.</small>
          </span>
          <input type="hidden" name="monthly_shown" value="1" />
        </label>
      )}
      <p className="muted">Premium includes it: makers with a live Premium listing get the full reports for that product&apos;s own website.</p>
      <div className="field" style={{ maxWidth: 260 }}>
        <label htmlFor="kit-price">Price per website ({CURRENCY})</label>
        <input id="kit-price" className="input" name="price" type="number" inputMode="decimal" min={LIMITS.minPrice / 100} max={LIMITS.maxPrice / 100} step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={!valid || undefined} />
        <small>{valid ? (paid.length ? `One payment of ${formatMoney(next, CURRENCY)} opens all paid tools for one website.` : "Not charged while every tool is free.") : `Between ${formatMoney(LIMITS.minPrice, CURRENCY)} and ${formatMoney(LIMITS.maxPrice, CURRENCY)}`}</small>
      </div>
      <footer className={styles.planFoot}>
        {state.error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{state.error}</p>}
        {state.ok && <p role="status" className="with-icon" style={{ color: "var(--success)", fontSize: "var(--text-sm)" }}><Icon name="check" size={14} />Saved. Live within a minute.</p>}
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending || !valid}>{pending ? "Saving…" : "Save"}</button>
      </footer>
    </form>
  );
}
