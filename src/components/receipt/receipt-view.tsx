import { Logo } from "@/components/brand-mark";
import "server-only";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/format";
import { planParts } from "@/lib/directory-service";
import { weekLabel } from "@/lib/weeks";
import { getPricing } from "@/lib/plans";
import { PAY_METHODS, type PayMethod } from "@/lib/pricing";
import { Icon } from "@/components/icon";
import { PrintButton } from "./print-button";
import styles from "./receipt.module.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

type Receipt = {
  userId: string; email?: string | null; number: string; item: string; detail: string; product: string;
  amount: number; currency: string; status: "Paid" | "Refunded"; paidAt: string; ref: string | null;
  /** Granted by an admin (cash, UPI, free…) rather than paid through Razorpay. */
  granted: PayMethod | null;
};

/**
 * A printable receipt for one payment: "p-<id>" (Premium / ads) "d-<id>" (done-for-you order) or "k-<id>" (SEO kit).
 * scope "own": the viewer's own payments only (404 otherwise). scope "admin": any payment (the caller has
 * already checked admin), billed to the buyer. Used by /dashboard/billing/receipt and /admin/payments/receipt.
 */
export async function ReceiptView({ raw, viewer, scope, back }: {
  raw: string;
  viewer: { id: string; email: string | null };
  scope: "own" | "admin";
  back: { href: string; label: string };
}) {
  const kind = raw.slice(0, 2);
  const id = raw.slice(2);
  if (!["p-", "d-", "k-"].includes(kind) || !UUID.test(id)) notFound();
  const supabase = await createClient(); // RLS: makers read their own rows, admins read all
  const scoped = <Q extends { eq: (c: string, v: string) => Q }>(q: Q) => (scope === "admin" ? q : q.eq("user_id", viewer.id));

  let r: Receipt | null = null;
  if (kind === "d-") {
    const { data: o } = await scoped(supabase.from("directory_orders").select("*").eq("id", id)).maybeSingle();
    if (o && o.status !== "pending" && o.status !== "failed") {
      r = {
        userId: o.user_id, email: o.contact_email,
        number: `LV-D-${id.slice(0, 8).toUpperCase()}`,
        item: `Done-for-you submissions: ${o.plan_name}`,
        detail: `${planParts({ directory_count: o.directory_count, social_count: o.social_count ?? 0, backlink_count: o.backlink_count ?? 0 }).join(", ")} · delivered within ${o.delivery_days} days`,
        product: o.product_name, amount: o.amount_cents, currency: o.currency,
        status: o.status === "refunded" ? "Refunded" : "Paid", paidAt: o.paid_at ?? o.created_at, ref: o.provider_ref ?? null, granted: null,
      };
    }
  } else if (kind === "k-") {
    const { data: o } = await scoped(supabase.from("seo_kit_orders").select("*").eq("id", id)).maybeSingle();
    if (o && (o.status === "paid" || o.status === "refunded")) {
      r = {
        userId: o.user_id, number: `LV-K-${id.slice(0, 8).toUpperCase()}`, item: "SEO pass", detail: "All paid SEO tools for one website, one-time payment", product: o.host,
        amount: o.amount_cents, currency: o.currency, status: o.status === "refunded" ? "Refunded" : "Paid", paidAt: o.paid_at ?? o.created_at, ref: o.provider_ref ?? null, granted: null,
      };
    }
  } else {
    const [{ data: p }, pricing] = await Promise.all([
      scoped(supabase.from("payments").select("*, product:products(name)").eq("id", id)).maybeSingle(),
      getPricing(),
    ]);
    if (p && (p.status === "paid" || p.status === "refunded")) {
      const weeks = (p.weeks ?? []) as string[];
      r = {
        userId: p.user_id,
        number: `LV-P-${id.slice(0, 8).toUpperCase()}`,
        item: p.kind === "premium" ? pricing.premium.name : pricing.ads[p.kind === "ad_feed" ? "feed" : "sidebar"].name,
        detail: weeks.length ? weeks.map((w) => weekLabel(w)).join(", ") : "",
        product: (p.product as { name: string } | null)?.name ?? "",
        amount: p.amount_cents, currency: p.currency,
        status: p.status === "refunded" ? "Refunded" : "Paid", paidAt: p.paid_at ?? p.created_at,
        ref: p.provider === "admin" ? null : p.provider_ref ?? null,
        granted: p.provider === "admin" ? ((p.method as PayMethod | null) ?? "free") : null,
      };
    }
  }
  if (!r) notFound();
  // Billed to the buyer's account email (an admin viewing someone else's receipt looks it up once).
  const billedTo = r.userId === viewer.id
    ? viewer.email
    : (await createAdminClient().auth.admin.getUserById(r.userId)).data.user?.email ?? r.email ?? "—";
  const free = r.amount === 0;
  const how = r.granted
    ? free ? "Granted free of charge by the Launchevo team." : `Paid to the Launchevo team by ${PAY_METHODS[r.granted].toLowerCase()}.`
    : "Paid online through Razorpay.";

  return (
    <div className={styles.page} data-receipt>
      <div className={styles.bar}>
        <Link href={back.href} className="btn btn-ghost btn-sm"><Icon name="arrowLeft" size={14} />{back.label}</Link>
        <PrintButton />
      </div>

      <article className={styles.sheet}>
        <header className={styles.top}>
          <div>
            <p className={styles.brand}><Logo /></p>
            <p className={styles.muted}>Payment receipt</p>
          </div>
          <dl className={styles.meta}>
            <div><dt>Receipt no.</dt><dd>{r.number}</dd></div>
            <div><dt>Date</dt><dd>{date(r.paidAt)}</dd></div>
            <div><dt>Status</dt><dd data-status={r.status}>{free && r.granted ? "Granted" : r.status}</dd></div>
          </dl>
        </header>

        <section className={styles.parties}>
          <div><h2>Billed to</h2><p>{billedTo}</p></div>
          {r.product && <div><h2>For</h2><p className="ugc">{r.product}</p></div>}
        </section>

        <table className={styles.table}>
          <thead><tr><th>Item</th><th>Amount</th></tr></thead>
          <tbody>
            <tr>
              <td><strong>{r.item}</strong>{r.detail && <small>{r.detail}</small>}</td>
              <td>{free ? "Free" : formatMoney(r.amount, r.currency)}</td>
            </tr>
          </tbody>
          <tfoot><tr><td>Total {r.status === "Refunded" ? "(refunded)" : free ? "" : "paid"}</td><td>{formatMoney(r.amount, r.currency)}</td></tr></tfoot>
        </table>

        <footer className={styles.foot}>
          {r.ref && <p>Payment reference: <code>{r.ref}</code></p>}
          <p>{how} Keep this page as your receipt; questions about it go to support from your account email.</p>
        </footer>
      </article>
    </div>
  );
}
