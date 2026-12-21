"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { openRazorpay } from "@/components/razorpay-checkout";
import { Icon } from "@/components/icon";
import { useViewer } from "@/components/viewer";
import { formatMoney } from "@/lib/format";
import { CURRENCY } from "@/lib/pricing";
import { planParts, type DirectoryPlan } from "@/lib/directory-service";
import { useDirectoryState } from "../store";
import { myProductBrief, type ProductBrief } from "../actions";
import { confirmDirectoryCheckout, startDirectoryCheckout } from "./checkout-actions";
import styles from "./autosubmit.module.css";

type Field = "productName" | "productUrl" | "tagline" | "description" | "contactEmail" | "notes";
const LIMIT: Record<Field, number> = { productName: 60, productUrl: 200, tagline: 60, description: 500, contactEmail: 254, notes: 500 };

/**
 * Pick a package, fill the brief (prefilled from this browser's launch kit), pay with Razorpay.
 * Prices shown here are display-only: the server re-reads the plan before charging.
 */
export function OrderForm({ plans }: { plans: DirectoryPlan[] }) {
  const router = useRouter();
  const viewer = useViewer();
  const { kit } = useDirectoryState();
  const [planId, setPlanId] = useState(plans[1]?.id ?? plans[0]?.id ?? "");
  const [edits, setEdits] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  // Signed in: fill blanks from their CleanLaunch product (the launch kit, if filled, still wins).
  const [brief, setBrief] = useState<ProductBrief | null>(null);
  useEffect(() => {
    if (viewer.authed) myProductBrief().then(setBrief, () => {});
  }, [viewer.authed]);

  // Untouched fields follow the launch kit (which loads after hydration); typed values win.
  const values: Record<Field, string> = {
    productName: edits.productName ?? (kit.name || brief?.name || ""),
    productUrl: edits.productUrl ?? (kit.url ? (kit.url.startsWith("http") ? kit.url : `https://${kit.url}`) : brief?.url ?? ""),
    tagline: edits.tagline ?? (kit.tagline || brief?.tagline || ""),
    description: edits.description ?? (kit.description || brief?.description || ""),
    contactEmail: edits.contactEmail ?? brief?.email ?? "",
    notes: edits.notes ?? "",
  };
  const set = (f: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setEdits((cur) => ({ ...cur, [f]: e.target.value }));
  const plan = plans.find((p) => p.id === planId);

  if (paid) {
    return (
      <div className={styles.done} role="status">
        <Icon name="checkCircle" size={22} />
        <div><strong>Payment received. We&apos;re on it.</strong><p>Your order is below. Each directory appears there as we submit it, and we&apos;ll email you when it&apos;s done.</p></div>
      </div>
    );
  }

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const session = await startDirectoryCheckout({ planId, ...values });
    if (!session.ok) {
      setBusy(false);
      if (session.login) return router.push("/login?next=/directories/autosubmit");
      return setError(session.error);
    }
    await openRazorpay(session, {
      onDismiss: () => setBusy(false),
      onFail: (msg) => { setBusy(false); setError(msg); },
      onSuccess: async (res) => {
        const out = await confirmDirectoryCheckout(res);
        setBusy(false);
        if (out.ok) { setPaid(true); router.refresh(); }
        else setError(out.error ?? "Verification failed. If money was deducted, your order appears within a minute.");
      },
    });
  }

  return (
    <form className={styles.form} onSubmit={pay}>
      <fieldset className={styles.plans}>
        <legend className="sr-only">Package</legend>
        {plans.map((p) => (
          <label key={p.id} className={styles.plan} data-on={p.id === planId || undefined}>
            <input type="radio" name="plan" value={p.id} checked={p.id === planId} onChange={() => setPlanId(p.id)} />
            <span className={styles.planName}>{p.name}</span>
            <span className={styles.planPrice}>{formatMoney(p.price_cents, CURRENCY)}</span>
            <span className={styles.planMeta}>{planParts(p).map((x) => <span key={x}>{x}</span>)}<span>{p.delivery_days} days</span></span>
            {p.blurb && <span className={styles.planBlurb}>{p.blurb}</span>}
          </label>
        ))}
      </fieldset>

      <div className={styles.brief}>
        <h3>Your product <small>What we&apos;ll submit{kit.name ? " (filled from your launch kit)" : brief?.name ? " (filled from your CleanLaunch product)" : ""}</small></h3>
        <div className={styles.grid2}>
          <label className="field"><span>Product name</span><input className="input" required maxLength={LIMIT.productName} value={values.productName} onChange={set("productName")} /></label>
          <label className="field"><span>Website</span><input className="input" type="url" required placeholder="https://" pattern="https://.*" maxLength={LIMIT.productUrl} value={values.productUrl} onChange={set("productUrl")} /></label>
        </div>
        <label className="field"><span>Tagline <small className="muted">{values.tagline.length}/{LIMIT.tagline}</small></span><input className="input" required minLength={5} maxLength={LIMIT.tagline} value={values.tagline} onChange={set("tagline")} /></label>
        <label className="field"><span>Description <small className="muted">{values.description.length}/{LIMIT.description}</small></span><textarea className="input" required rows={4} minLength={20} maxLength={LIMIT.description} value={values.description} onChange={set("description")} /></label>
        <div className={styles.grid2}>
          <label className="field"><span>Email for updates <small className="muted">blank = your account email</small></span><input className="input" type="email" maxLength={LIMIT.contactEmail} value={values.contactEmail} onChange={set("contactEmail")} /></label>
          <label className="field"><span>Notes <small className="muted">optional</small></span><input className="input" maxLength={LIMIT.notes} placeholder="Category, launch date, logins we should know…" value={values.notes} onChange={set("notes")} /></label>
        </div>
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {viewer.ready && !viewer.authed ? (
        <Link href="/login?next=/directories/autosubmit" className="btn btn-primary btn-block"><Icon name="lock" size={16} />Log in to order</Link>
      ) : (
        <button type="submit" className="btn btn-primary btn-block" disabled={busy || !plan}>
          {busy ? "Opening checkout…" : plan ? `Pay ${formatMoney(plan.price_cents, CURRENCY)} · ${plan.name}` : "Pick a package"}
        </button>
      )}
      <p className={styles.fine}>One-time payment, secure checkout by Razorpay. Directories decide what they publish, so we promise the work, not approvals. Social profiles are made on your email and handed over: we never ask for passwords.</p>
    </form>
  );
}
