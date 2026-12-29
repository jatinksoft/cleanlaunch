"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { confirmCheckout, startCheckout } from "./checkout-actions";
import { openRazorpay } from "@/components/razorpay-checkout";
import { Icon } from "@/components/icon";
import { formatMoney } from "@/lib/format";
import { AD_PLACEMENTS, CURRENCY, KIND_OF, adTotal, hasBundle, type AdPlacement, type Pricing } from "@/lib/pricing";
import styles from "./pricing.module.css";

type MyProduct = { id: string; name: string; is_premium: boolean; status?: string };
type WeekOption = { id: string; label: string; dates: string; taken: Record<AdPlacement, boolean> };

type Props =
  | { mode: "premium"; pricing: Pricing; products: MyProduct[] | null; initialProduct?: string; initialPlacement?: undefined }
  | { mode: "ad"; pricing: Pricing; products: MyProduct[] | null; weeks: WeekOption[]; initialProduct?: string; initialPlacement?: AdPlacement };

/**
 * One component for both purchases so the payment flow lives in one place.
 * products === null means "logged out"; [] means "no approved products yet".
 * Prices arrive as a prop (from the plans table) and are display-only: the server recomputes the charge.
 */
export function PurchaseForm(props: Props) {
  const router = useRouter();
  const [productId, setProductId] = useState(props.initialProduct ?? props.products?.[0]?.id ?? "");
  const openPlacements = AD_PLACEMENTS.filter((k) => props.pricing.ads[k].active);
  const [placement, setPlacement] = useState<AdPlacement>(
    props.initialPlacement && openPlacements.includes(props.initialPlacement) ? props.initialPlacement : (openPlacements[0] ?? "feed"),
  );
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const paused = props.mode === "premium" ? !props.pricing.premium.active : openPlacements.length === 0;
  if (paused) {
    return <p className={styles.gate}><Icon name="pause" size={16} />{props.mode === "premium" ? "Premium upgrades are paused right now." : "Ad bookings are paused right now."}</p>;
  }
  if (props.products === null) {
    const next = props.mode === "ad" ? "/pricing#book" : "/pricing#premium";
    return (
      <div className={styles.gate}>
        <Icon name="lock" size={16} />
        <span>{props.mode === "ad" ? "Log in to pick your weeks and book." : "Log in to upgrade one of your products."}</span>
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn btn-primary btn-sm">Log in</Link>
      </div>
    );
  }
  if (props.products.length === 0) {
    return (
      <div style={{ display: "grid", gap: "var(--space-2)" }}>
        <Link href="/submit" className="btn btn-primary btn-block">Launch a product first</Link>
        <p className="muted" style={{ fontSize: "var(--text-xs)", textAlign: "center" }}>Upgrades and ads unlock once your listing is approved.</p>
      </div>
    );
  }

  const product = props.products.find((p) => p.id === productId);
  const plan = props.pricing.ads[placement];
  const total = props.mode === "premium" ? props.pricing.premium.price : adTotal(plan, picked.length);
  const disabled =
    busy || !product || (props.mode === "premium" ? product.is_premium : picked.length === 0);

  function toggleWeek(id: string) {
    setPicked((cur) => (cur.includes(id) ? cur.filter((w) => w !== id) : cur.length >= plan.maxWeeks ? cur : [...cur, id]));
  }

  async function pay() {
    setError("");
    setBusy(true);
    const session = await startCheckout(
      props.mode === "premium"
        ? { kind: "premium", productId }
        : { kind: KIND_OF[placement], productId, weeks: picked },
    );
    if (!session.ok) {
      setBusy(false);
      if (session.login) return router.push("/login?next=/pricing");
      return setError(session.error);
    }
    await openRazorpay(session, {
      onDismiss: () => setBusy(false),
      onFail: (msg) => { setBusy(false); setError(msg); },
      onSuccess: async (res) => {
        const out = await confirmCheckout(res);
        if (out.ok && out.slug) router.push(`/p/${out.slug}?paid=1`);
        else { setBusy(false); setError(out.error ?? "Verification failed. If money was deducted it will apply within a minute."); }
      },
    });
  }

  return (
    <div className={styles.buy}>
      <label className="field">
        <span className={styles.buyLabel}>Product</span>
        <select className="input" value={productId} onChange={(e) => setProductId(e.target.value)}>
          {props.products.map((p) => (
            <option key={p.id} value={p.id}>{p.name}{props.mode === "premium" && p.is_premium ? " (already Premium)" : p.status === "awaiting_plan" ? " (approved, goes live with Premium)" : ""}</option>
          ))}
        </select>
      </label>

      {props.mode === "ad" && (
        <>
          <div className={styles.segment} role="radiogroup" aria-label="Placement">
            {openPlacements.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={placement === k} onClick={() => { setPlacement(k); setPicked([]); }}>
                {props.pricing.ads[k].name} · {formatMoney(props.pricing.ads[k].price, CURRENCY)}/wk
              </button>
            ))}
          </div>
          <fieldset className={styles.weeks}>
            <legend className={styles.buyLabel}>Weeks (up to {plan.maxWeeks}{hasBundle(plan) && `; ${plan.bundle.percentOff}% off for ${plan.bundle.minWeeks}+`})</legend>
            {props.weeks.map((w) => {
              const taken = w.taken[placement];
              const on = picked.includes(w.id);
              return (
                <label key={w.id} className={styles.week} data-taken={taken || undefined} data-on={on || undefined}>
                  <input type="checkbox" disabled={taken} checked={on} onChange={() => toggleWeek(w.id)} />
                  <strong>{w.label}</strong>
                  <small>{taken ? "Booked" : w.dates}</small>
                </label>
              );
            })}
          </fieldset>
        </>
      )}

      {props.mode === "ad" && picked.length > 0 && (
        // The sum, shown before paying (bug #46): weeks × price, then the bundle discount if it applies.
        <p className="muted" style={{ fontSize: "var(--text-sm)", margin: 0 }}>
          {picked.length} × {formatMoney(plan.price, CURRENCY)} = {formatMoney(plan.price * picked.length, CURRENCY)}
          {total < plan.price * picked.length && <> · {plan.bundle.percentOff}% off: −{formatMoney(plan.price * picked.length - total, CURRENCY)} · <strong>{formatMoney(total, CURRENCY)}</strong></>}
        </p>
      )}
      <button type="button" className="btn btn-primary btn-block" onClick={pay} disabled={disabled}>
        {busy ? "Opening secure checkout…" : product?.is_premium && props.mode === "premium" ? "Already Premium" : <>Pay {formatMoney(total, CURRENCY)}<Icon name="arrowRight" size={16} /></>}
      </button>
      {error && <p role="alert" className={styles.err}>{error}</p>}
      <p className="with-icon muted" style={{ fontSize: "var(--text-xs)", justifyContent: "center" }}>
        <Icon name="shield" size={12} />One-time payment via Razorpay · UPI, cards, netbanking · <a href="/refund-policy" target="_blank">Refund policy</a>
      </p>
    </div>
  );
}
