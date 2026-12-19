import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ITEM_LABEL, KIND_LABEL, ORDER_LABEL, TASK_LABEL, planParts, type ItemStatus, type OrderStatus, type TaskKind, type TaskStatus } from "@/lib/directory-service";
import { formatMoney } from "@/lib/format";
import { Icon } from "@/components/icon";
import styles from "./autosubmit.module.css";

/* Shared by /directories/autosubmit and /dashboard/backlinks. */

type OrderRow = {
  id: string; plan_name: string; directory_count: number; social_count?: number; backlink_count?: number; delivery_days: number; amount_cents: number; currency: string;
  status: OrderStatus; product_name: string; paid_at: string | null; created_at: string; admin_note: string | null;
  directory_order_items: { status: ItemStatus; listing_url: string | null; directories: { name: string; slug: string } | null }[];
  directory_order_tasks?: { id: string; kind: TaskKind; label: string; status: TaskStatus; result_url: string | null; link_type: string | null }[];
};

/** The signed-in maker's paid orders with per-directory progress. RLS limits rows to their own. */
export async function MyOrders() {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();
  const base = "*, directory_order_items(status, listing_url, directories(name, slug))";
  const run = (cols: string) => supabase.from("directory_orders").select(cols).not("status", "in", "(pending,failed)").order("created_at", { ascending: false }).limit(20);
  let { data, error } = await run(`${base}, directory_order_tasks(id, kind, label, status, result_url, link_type)`);
  if (error) ({ data, error } = await run(base)); // before migration 0027
  if (error || !data?.length) return null;
  const orders = data as unknown as OrderRow[];

  return (
    <section className={styles.section} aria-labelledby="orders-title" id="orders">
      <h2 id="orders-title">Your orders</h2>
      {orders.map((o) => {
        const items = o.directory_order_items;
        const tasks = o.directory_order_tasks ?? [];
        const tasksDone = tasks.filter((t) => t.status === "done").length;
        const total = o.directory_count + tasks.length;
        const sent = items.filter((i) => i.status === "submitted" || i.status === "live").length;
        const live = items.filter((i) => i.status === "live").length;
        const due = o.paid_at ? new Date(new Date(o.paid_at).getTime() + o.delivery_days * 86_400_000) : null;
        return (
          <article key={o.id} className={styles.order}>
            <header>
              <div>
                <strong className="ugc">{o.product_name}</strong>
                <small>{o.plan_name} ({planParts({ directory_count: o.directory_count, social_count: o.social_count ?? 0, backlink_count: o.backlink_count ?? 0 }).join(", ")}) · {formatMoney(o.amount_cents, o.currency)}{due && o.status !== "done" && o.status !== "refunded" ? ` · due ${due.toLocaleDateString("en", { month: "short", day: "numeric" })}` : ""}</small>
              </div>
              <span className={styles.badge} data-status={o.status}>{ORDER_LABEL[o.status]}</span>
            </header>
            <div className={styles.meter} aria-label={`${sent + tasksDone} of ${total} done, ${live} directories live`}>
              <i style={{ width: `${(100 * (sent + tasksDone)) / Math.max(1, total)}%` }} />
              <i data-live style={{ width: `${(100 * (live + tasksDone)) / Math.max(1, total)}%` }} />
            </div>
            <p className={styles.meterText}>
              {o.directory_count > 0 && <><b>{sent}</b>/{o.directory_count} directories submitted · <b>{live}</b> live</>}
              {tasks.length > 0 && <>{o.directory_count > 0 && " · "}<b>{tasksDone}</b>/{tasks.length} profiles &amp; backlinks done</>}
            </p>
            {o.admin_note && <p className={`${styles.note} ugc`}>{o.admin_note}</p>}
            {tasks.length > 0 && (
              <ul className={styles.items}>
                {tasks.map((t) => (
                  <li key={t.id} data-status={t.status === "done" ? "live" : t.status === "in_progress" ? "submitted" : t.status}>
                    <span><small className={styles.kindTag}>{KIND_LABEL[t.kind]}</small> <span className="ugc">{t.label}</span></span>
                    {t.result_url && t.status === "done"
                      ? <a href={t.result_url} target="_blank" rel="noopener nofollow ugc">{t.link_type === "dofollow" ? "Live · dofollow" : "Live"} <Icon name="external" size={11} /></a>
                      : <em>{TASK_LABEL[t.status]}</em>}
                  </li>
                ))}
              </ul>
            )}
            {items.length > 0 && (
              <details>
                <summary>See all {items.length} directories</summary>
                <ul className={styles.items}>
                  {items.map((i, n) => (
                    <li key={i.directories?.slug ?? n} data-status={i.status}>
                      <span>{i.directories?.name ?? "Removed directory"}</span>
                      {i.listing_url ? <a href={i.listing_url} target="_blank" rel="noopener nofollow ugc">{ITEM_LABEL[i.status]} <Icon name="external" size={11} /></a> : <em>{ITEM_LABEL[i.status]}</em>}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </article>
        );
      })}
    </section>
  );
}
