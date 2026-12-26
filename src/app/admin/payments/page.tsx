import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { formatMoney, timeAgo } from "@/lib/format";
import { weekLabel } from "@/lib/weeks";
import { PAY_METHODS, type PayMethod } from "@/lib/pricing";
import { Icon } from "@/components/icon";
import ui from "@/components/console.module.css";
import styles from "./payments.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Payments" };

const KIND: Record<string, string> = { premium: "Premium", ad_feed: "Feed ad", ad_sidebar: "Sidebar ad", directory: "Done-for-you", seo_kit: "SEO pass" };
const TYPES = { all: "All", premium: "Premium", ads: "Ads", directory: "Done-for-you", seo_kit: "SEO pass" } as const;
const STATUSES = { any: "Any status", paid: "Paid", pending: "Processing", refunded: "Refunded", attention: "Needs refund" } as const;
type TypeFilter = keyof typeof TYPES;
type StatusFilter = keyof typeof STATUSES;
const PER_PAGE = 25;
/** Rows read per source: enough history for search and paging at today's volume; raise when it grows. */
const WINDOW = 1000;

type Row = {
  id: string; kind: string; weeks: string[]; amount_cents: number; currency: string; status: string;
  needs_attention: boolean; provider: string | null; provider_ref?: string | null; method?: PayMethod | null; note?: string | null; created_at: string;
  product: { name: string; slug: string } | null;
  buyer: { full_name: string | null; username: string | null } | null;
  /** Directory orders: package name, the order's product name and contact email. */
  label?: string; productName?: string; email?: string;
};

/** Every payment (Premium, ads, done-for-you orders) with search, type/status filters, paging and a receipt per row. RLS: admins read all. */
export default async function AdminPaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  await requireAdmin("/admin/payments");
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const q = str(sp.q).trim().toLowerCase().slice(0, 80);
  const type: TypeFilter = str(sp.type) in TYPES ? (str(sp.type) as TypeFilter) : "all";
  const status: StatusFilter = str(sp.status) in STATUSES ? (str(sp.status) as StatusFilter) : "any";
  const page = Math.max(1, Math.min(1000, Number.parseInt(str(sp.page), 10) || 1));

  const supabase = await createClient();
  const payments = (cols: string) => supabase.from("payments").select(cols).neq("status", "failed").order("created_at", { ascending: false }).limit(WINDOW);
  const [first, orders, kits] = await Promise.all([
    payments("*, product:products(name, slug), buyer:profiles(full_name, username)"), // * so the page still loads before migration 0023 adds method + note
    supabase
      .from("directory_orders")
      .select("id, user_id, plan_name, amount_cents, currency, status, provider, provider_ref, product_name, contact_email, paid_at, created_at")
      .not("status", "in", "(pending,failed)")
      .order("created_at", { ascending: false })
      .limit(WINDOW),
    supabase // migration 0042
      .from("seo_kit_orders")
      .select("id, host, amount_cents, currency, status, needs_attention, provider_ref, paid_at, created_at, buyer:profiles(full_name, username)")
      .in("status", ["paid", "refunded"])
      .order("created_at", { ascending: false })
      .limit(WINDOW),
  ]);
  const { data, error } = first.error && first.error.code !== "42P01" ? await payments("*, product:products(name, slug)") : first; // buyer join unavailable: still list payments
  type Order = { id: string; user_id: string; plan_name: string; amount_cents: number; currency: string; status: string; provider: string | null; provider_ref: string | null; product_name: string; contact_email: string; paid_at: string | null; created_at: string };
  if (orders.error) console.error("[admin.payments.orders]", orders.error.code, orders.error.message);
  const orderList = (orders.error ? [] : orders.data ?? []) as unknown as Order[];
  // directory_orders.user_id points at auth.users, not profiles, so buyer names come in one extra read.
  const buyerIds = [...new Set(orderList.map((o) => o.user_id))];
  const { data: buyers } = buyerIds.length
    ? await supabase.from("profiles").select("id, full_name, username").in("id", buyerIds)
    : { data: [] };
  const buyerOf = new Map(((buyers ?? []) as { id: string; full_name: string | null; username: string | null }[]).map((b) => [b.id, b]));
  const orderRows: Row[] = orderList.map((o) => ({
    id: o.id, kind: "directory", weeks: [], amount_cents: o.amount_cents, currency: o.currency, status: o.status === "refunded" ? "refunded" : "paid",
    needs_attention: false, provider: o.provider, provider_ref: o.provider_ref, created_at: o.paid_at ?? o.created_at, product: null,
    buyer: buyerOf.get(o.user_id) ?? null, label: o.plan_name, productName: o.product_name, email: o.contact_email,
  }));
  type Kit = Pick<Row, "id" | "amount_cents" | "currency" | "status" | "needs_attention" | "provider_ref" | "created_at" | "buyer"> & { host: string; paid_at: string | null };
  const kitRows: Row[] = ((kits.error ? [] : kits.data ?? []) as unknown as Kit[]).map(({ host, paid_at, ...k }) => ({ ...k, kind: "seo_kit", weeks: [], provider: "razorpay", created_at: paid_at ?? k.created_at, product: null, productName: host }));
  const all = [...((error ? [] : data ?? []) as unknown as Row[]), ...orderRows, ...kitRows].sort((a, b) => b.created_at.localeCompare(a.created_at));

  const ofType = (r: Row, t: TypeFilter) => t === "all" || (t === "ads" ? r.kind.startsWith("ad_") : r.kind === t);
  const ofStatus = (r: Row) => status === "any" || (status === "attention" ? r.needs_attention : r.status === status);
  const hay = (r: Row) => [r.product?.name, r.productName, r.label, r.email, r.buyer?.full_name, r.buyer?.username, r.id, r.provider_ref, KIND[r.kind]].filter(Boolean).join(" ").toLowerCase();
  const matched = all.filter((r) => ofType(r, type) && ofStatus(r) && (!q || hay(r).includes(q)));
  const pages = Math.max(1, Math.ceil(matched.length / PER_PAGE));
  const current = Math.min(page, pages);
  const rows = matched.slice((current - 1) * PER_PAGE, current * PER_PAGE);

  const sum = (list: Row[]) => list.filter((r) => r.status === "paid").reduce<Record<string, number>>((a, r) => ({ ...a, [r.currency]: (a[r.currency] ?? 0) + r.amount_cents }), {});
  const money = (m: Record<string, number>) => Object.entries(m).map(([c, v]) => formatMoney(v, c)).join(" · ") || "—";
  const attention = all.filter((r) => r.needs_attention).length;
  const href = (over: Record<string, string | number>) => {
    const p = new URLSearchParams();
    const v = { q, type, status, page: current, ...over };
    if (v.q) p.set("q", String(v.q));
    if (v.type !== "all") p.set("type", String(v.type));
    if (v.status !== "any") p.set("status", String(v.status));
    if (Number(v.page) > 1) p.set("page", String(v.page));
    const s = p.toString();
    return `/admin/payments${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <header className={ui.head}>
        <div>
          <h1>Payments</h1>
          <p>Premium upgrades, ad bookings, done-for-you directory orders and SEO passes.</p>
        </div>
      </header>
      {error?.code === "42P01" && <p className="notice">Run migration 0009 to enable payments.</p>}

      <dl className={styles.kpis}>
        <div><dt>Received</dt><dd>{money(sum(all))}</dd></div>
        <div><dt>Payments</dt><dd>{all.filter((r) => r.status === "paid").length}</dd></div>
        <div><dt>{q || type !== "all" || status !== "any" ? "In this view" : "Refunded"}</dt><dd>{q || type !== "all" || status !== "any" ? money(sum(matched)) : all.filter((r) => r.status === "refunded").length}</dd></div>
        <div data-alert={attention > 0 || undefined}><dt>Needs refund</dt><dd>{attention > 0 ? <Link href={href({ status: "attention", page: 1 })}>{attention}</Link> : 0}</dd></div>
      </dl>

      <nav className={styles.tabs} aria-label="Type">
        {(Object.keys(TYPES) as TypeFilter[]).map((t) => (
          <Link key={t} href={href({ type: t, page: 1 })} aria-current={t === type ? "page" : undefined}>
            {TYPES[t]} <small>{all.filter((r) => ofType(r, t)).length}</small>
          </Link>
        ))}
      </nav>

      <form className={styles.filters} role="search">
        {type !== "all" && <input type="hidden" name="type" value={type} />}
        <label className={styles.search}>
          <Icon name="search" size={15} />
          <input name="q" className="input" defaultValue={q} placeholder="Search product, buyer, email or payment ID" aria-label="Search payments" />
        </label>
        <select name="status" className="input" defaultValue={status} aria-label="Status">
          {(Object.keys(STATUSES) as StatusFilter[]).map((s) => <option key={s} value={s}>{STATUSES[s]}</option>)}
        </select>
        <button className="btn btn-ghost btn-sm">Filter</button>
        {(q || status !== "any") && <Link href={href({ q: "", status: "any", page: 1 })} className={styles.reset}>Clear</Link>}
      </form>

      {rows.length === 0 ? (
        <p className={styles.empty}>{all.length === 0 ? "No payments yet." : "No payments match these filters."}</p>
      ) : (
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <thead>
              <tr><th>Product</th><th>Buyer</th><th>Item</th><th className={ui.num}>Amount</th><th>Status</th><th>When</th><th><span className="sr-only">Receipt</span></th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const buyer = r.buyer?.full_name || (r.buyer?.username ? `@${r.buyer.username}` : null);
                return (
                  <tr key={`${r.kind}-${r.id}`}>
                    <td className="ugc">
                      {r.product ? <Link href={`/p/${r.product.slug}`} className={styles.strong}>{r.product.name}</Link> : <span className={styles.strong}>{r.productName ?? "—"}</span>}
                    </td>
                    <td className="ugc">{buyer ?? "—"}{r.email && <small className={styles.sub}>{r.email}</small>}</td>
                    <td>
                      {r.kind === "directory" ? <Link href={`/admin/directories/orders/${r.id}`}>{KIND.directory} · {r.label}</Link> : KIND[r.kind] ?? r.kind}
                      {r.weeks.length > 0 && <small className={styles.sub}>{r.weeks.map((w) => weekLabel(w)).join(", ")}</small>}
                    </td>
                    <td className={ui.num}><strong>{formatMoney(r.amount_cents, r.currency)}</strong></td>
                    <td>
                      <span className={styles.pill} data-status={r.needs_attention ? "attention" : r.status}>{r.needs_attention ? "needs refund" : r.status === "pending" ? "processing" : r.status}</span>
                      {r.provider === "admin" && <small className={styles.sub}>by admin: {PAY_METHODS[r.method ?? "free"]}</small>}
                      {r.note && <small className={styles.sub}>{r.note}</small>}
                    </td>
                    <td className="muted" title={new Date(r.created_at).toLocaleString("en-IN")}>{timeAgo(r.created_at)}</td>
                    <td>
                      {(r.status === "paid" || r.status === "refunded") && (
                        <Link href={`/admin/payments/receipt/${r.kind === "directory" ? "d" : r.kind === "seo_kit" ? "k" : "p"}-${r.id}`} className={styles.receipt}>Receipt</Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav className={styles.pager} aria-label="Pages">
          <span>{(current - 1) * PER_PAGE + 1}–{Math.min(current * PER_PAGE, matched.length)} of {matched.length}</span>
          <div>
            {current > 1 ? <Link href={href({ page: current - 1 })} className="btn btn-ghost btn-sm" rel="prev"><Icon name="arrowLeft" size={14} />Previous</Link> : <span className="btn btn-ghost btn-sm" aria-disabled="true"><Icon name="arrowLeft" size={14} />Previous</span>}
            <span className={styles.pageNo}>Page {current} of {pages}</span>
            {current < pages ? <Link href={href({ page: current + 1 })} className="btn btn-ghost btn-sm" rel="next">Next<Icon name="arrowRight" size={14} /></Link> : <span className="btn btn-ghost btn-sm" aria-disabled="true">Next<Icon name="arrowRight" size={14} /></span>}
          </div>
        </nav>
      )}
    </>
  );
}
