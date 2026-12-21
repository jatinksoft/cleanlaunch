import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ITEM_LABEL, KIND_LABEL, ORDER_LABEL, TASK_LABEL, planParts, type ItemStatus, type OrderStatus, type TaskKind, type TaskStatus } from "@/lib/directory-service";
import { formatMoney } from "@/lib/format";
import { Icon } from "@/components/icon";
import ui from "@/components/console.module.css";
import styles from "./order.module.css";

// Per-visitor page: rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

type Order = {
  id: string; plan_name: string; directory_count: number; social_count?: number; backlink_count?: number; delivery_days: number;
  amount_cents: number; currency: string; status: OrderStatus; product_name: string; product_url: string; paid_at: string | null; admin_note: string | null;
  directory_order_items: { status: ItemStatus; listing_url: string | null; directories: { name: string; url: string; dr: number | null } | null }[];
  directory_order_tasks?: { id: string; kind: TaskKind; label: string; status: TaskStatus; result_url: string | null; link_type: string | null }[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDER: ItemStatus[] = ["live", "submitted", "queued", "rejected"];
const day = (d: Date) => d.toLocaleDateString("en", { month: "short", day: "numeric" });

/** The maker's view of one done-for-you order: every directory and task with its status and link. RLS: own orders only. */
export default async function OrderPage({ params }: PageProps<"/dashboard/orders/[id]">) {
  const { id } = await params;
  const user = await requireUser(`/dashboard/orders/${id}`);
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const base = "*, directory_order_items(status, listing_url, directories(name, url, dr))";
  const run = (cols: string) => supabase.from("directory_orders").select(cols).eq("id", id).eq("user_id", user.id).not("status", "in", "(pending,failed)").maybeSingle();
  let { data, error } = await run(`${base}, directory_order_tasks(id, kind, label, status, result_url, link_type)`);
  if (error) ({ data, error } = await run(base)); // before migration 0027
  if (error || !data) notFound();
  const o = data as unknown as Order;

  const items = [...o.directory_order_items].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || (a.directories?.name ?? "").localeCompare(b.directories?.name ?? ""));
  const tasks = o.directory_order_tasks ?? [];
  const sent = items.filter((i) => i.status === "submitted" || i.status === "live").length;
  const live = items.filter((i) => i.status === "live").length;
  const tasksDone = tasks.filter((t) => t.status === "done").length;
  const total = items.length + tasks.length;
  const due = o.paid_at ? new Date(new Date(o.paid_at).getTime() + o.delivery_days * 86_400_000) : null;

  return (
    <>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/dashboard/backlinks"><Icon name="arrowLeft" size={14} />Directories &amp; backlinks</Link>
      </nav>
      <header className={ui.head}>
        <div>
          <h1 className="ugc">{o.product_name}</h1>
          <p>{o.plan_name} · {planParts({ directory_count: o.directory_count, social_count: o.social_count ?? 0, backlink_count: o.backlink_count ?? 0 }).join(", ")}{due && o.status !== "done" && o.status !== "refunded" ? ` · due ${day(due)}` : ""}</p>
        </div>
        <div className={styles.actions}>
          <span className={styles.badge} data-status={o.status}>{ORDER_LABEL[o.status]}</span>
          <Link href={`/dashboard/billing/receipt/d-${o.id}`} className="btn btn-ghost btn-sm">Receipt</Link>
        </div>
      </header>

      <section className={styles.summary} aria-label="Progress">
        <div className={styles.bar} aria-hidden="true">
          <i style={{ width: `${(100 * (sent + tasksDone)) / Math.max(1, total)}%` }} />
          <i data-live style={{ width: `${(100 * (live + tasksDone)) / Math.max(1, total)}%` }} />
        </div>
        <dl className={styles.kpis}>
          <div><dt>Submitted</dt><dd>{sent}<small>/{items.length}</small></dd></div>
          <div><dt>Live</dt><dd data-good>{live}</dd></div>
          <div><dt>Profiles &amp; backlinks</dt><dd>{tasksDone}<small>/{tasks.length}</small></dd></div>
          <div><dt>Paid</dt><dd className={styles.small}>{formatMoney(o.amount_cents, o.currency)}</dd></div>
        </dl>
        {o.admin_note && <p className={`${styles.note} ugc`}><Icon name="message" size={14} />{o.admin_note}</p>}
      </section>

      {items.length > 0 && (
        <section className={styles.block} aria-labelledby="dirs">
          <h2 id="dirs">Directories <small>{items.length}</small></h2>
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead><tr><th>Directory</th><th className={ui.num}>DR</th><th>Status</th><th className={ui.num}>Listing</th></tr></thead>
              <tbody>
                {items.map((i, n) => (
                  <tr key={n}>
                    <td><strong>{i.directories?.name ?? "Removed directory"}</strong></td>
                    <td className={ui.num}>{i.directories?.dr ?? "—"}</td>
                    <td><span className={styles.badge} data-status={i.status}>{ITEM_LABEL[i.status]}</span></td>
                    <td className={ui.num}>
                      {i.listing_url ? <a href={i.listing_url} target="_blank" rel="noopener nofollow ugc" className={styles.link}>View <Icon name="external" size={12} /></a> : <span className="muted">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tasks.length > 0 && (
        <section className={styles.block} aria-labelledby="tasks">
          <h2 id="tasks">Social profiles &amp; backlinks <small>{tasks.length}</small></h2>
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead><tr><th>Type</th><th>What</th><th>Status</th><th className={ui.num}>Result</th></tr></thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id}>
                    <td className="muted">{KIND_LABEL[t.kind]}</td>
                    <td className="ugc"><strong>{t.label}</strong></td>
                    <td><span className={styles.badge} data-status={t.status}>{TASK_LABEL[t.status]}</span></td>
                    <td className={ui.num}>
                      {t.result_url && t.status === "done"
                        ? <a href={t.result_url} target="_blank" rel="noopener nofollow ugc" className={styles.link}>{t.link_type === "dofollow" ? "Dofollow" : "View"} <Icon name="external" size={12} /></a>
                        : <span className="muted">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
