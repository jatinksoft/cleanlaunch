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
import { myProducts, type MyProducts } from "../actions";
import { confirmDirectoryCheckout, startDirectoryCheckout } from "./checkout-actions";
import { DirectoryPicker, pickDirectories, type PoolDirectory } from "./directory-picker";
import { alreadyLive } from "@/lib/directory-queue";
import styles from "./autosubmit.module.css";

type Field = "productName" | "productUrl" | "tagline" | "description" | "contactEmail" | "notes";
const LIMIT: Record<Field, number> = { productName: 60, productUrl: 200, tagline: 60, description: 500, contactEmail: 254, notes: 500 };

/**
 * Pick a package, fill the brief (prefilled from this browser's launch kit), pay with Razorpay.
 * Prices shown here are display-only: the server re-reads the plan before charging.
 */
export function OrderForm({ plans, pool }: { plans: DirectoryPlan[]; pool: PoolDirectory[] }) {
  const router = useRouter();
  const viewer = useViewer();
  const { kit } = useDirectoryState();
  const [planId, setPlanId] = useState(plans[1]?.id ?? plans[0]?.id ?? "");
  const [edits, setEdits] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [skip, setSkip] = useState<string[]>([]);
  // Signed in: which of their Launchevo products this order is for. Its listings are filed under it.
  const [mine, setMine] = useState<MyProducts | null>(null);
  const [chosen, setChosen] = useState<string | null>(null); // null = default (newest product); "" = another site
  useEffect(() => {
    if (!viewer.authed) return;
    myProducts().then((m) => {
      setMine(m);
      // Opened from a product workspace (?product=<id>): preselect that product.
      const want = new URLSearchParams(window.location.search).get("product");
      if (want && m?.products.some((x) => x.id === want)) setChosen(want);
    }, () => {});
  }, [viewer.authed]);
  const productId = chosen ?? mine?.products[0]?.id ?? "";
  const product = mine?.products.find((p) => p.id === productId);
  function pick(id: string) {
    setChosen(id);
    setEdits((cur) => ({ contactEmail: cur.contactEmail, notes: cur.notes })); // the brief follows the new product
  }

  // Untouched fields follow the chosen product, else the launch kit (which loads after hydration); typed values win.
  const kitUrl = kit.url ? (kit.url.startsWith("http") ? kit.url : `https://${kit.url}`) : "";
  const values: Record<Field, string> = {
    productName: edits.productName ?? (product ? product.name : kit.name || ""),
    productUrl: edits.productUrl ?? (product ? product.url : kitUrl),
    tagline: edits.tagline ?? (product ? product.tagline : kit.tagline || ""),
    description: edits.description ?? (product ? product.description : kit.description || ""),
    contactEmail: edits.contactEmail ?? mine?.email ?? "",
    notes: edits.notes ?? "",
  };
  const set = (f: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setEdits((cur) => ({ ...cur, [f]: e.target.value }));
  const plan = plans.find((p) => p.id === planId);
  const needed = plan?.directory_count ?? 0;
  const live = alreadyLive(mine?.live ?? [], productId || null, mine?.products.length ?? 0);
  const available = pool.filter((d) => !live.has(d.slug)).length;
  const short = needed > 0 && pickDirectories(pool, skip, needed, live).length < Math.min(needed, available);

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
    const session = await startDirectoryCheckout({ planId, productId, skip, ...values });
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

      {needed > 0 && pool.length > 0 && <DirectoryPicker pool={pool} count={needed} skip={skip} live={live} onChange={setSkip} />}

      <div className={styles.brief}>
        <h3>Your product <small>What we&apos;ll submit{product ? " (filled from your Launchevo product)" : kit.name ? " (filled from your launch kit)" : ""}</small></h3>
        {mine && mine.products.length > 0 && (
          <label className="field">
            <span>Which product is this for? <small className="muted">its listings show up under it on your dashboard</small></span>
            <select className="input" value={productId} onChange={(e) => pick(e.target.value)}>
              {mine.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value="">Another site (not on Launchevo)</option>
            </select>
          </label>
        )}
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
        <button type="submit" className="btn btn-primary btn-block" disabled={busy || !plan || short}>
          {busy ? "Opening checkout…" : plan ? `Pay ${formatMoney(plan.price_cents, CURRENCY)} · ${plan.name}` : "Pick a package"}
        </button>
      )}
      <p className={styles.fine}>One-time payment, secure checkout by Razorpay. Directories decide what they publish, so we promise the work, not approvals. Social profiles are made on your email and handed over: we never ask for passwords. <a href="/refund-policy" target="_blank">Refund policy</a></p>
    </form>
  );
}
