import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  addDirectoryOrderItem, addDirectoryOrderTask, bulkDirectoryOrderItems, bulkDirectoryOrderTasks,
  updateDirectoryOrder, updateDirectoryOrderItem, updateDirectoryOrderTask,
} from "@/app/admin/actions";
import { BulkBar, BulkButton } from "@/components/bulk-bar";
import { Icon } from "@/components/icon";
import { getAdminDirectoryOrder, requireAdmin } from "@/lib/admin";
import { ITEM_LABEL, KIND_LABEL, ORDER_LABEL, TASK_LABEL, planParts, type ItemStatus, type TaskKind, type TaskStatus } from "@/lib/directory-service";
import { formatMoney } from "@/lib/format";
import { orderStats } from "../stats";
import ui from "@/components/console.module.css";
import styles from "../../directories.module.css";

// Per-visitor page (session): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Order" };

const ITEM_STATUSES = Object.keys(ITEM_LABEL) as ItemStatus[];
const TASK_STATUSES = Object.keys(TASK_LABEL) as TaskStatus[];
const KINDS = Object.keys(KIND_LABEL) as TaskKind[];
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" }) : "—");

/** One done-for-you order: progress, the brief, and every directory and task with single and bulk updates. */
export default async function AdminDirectoryOrderPage({ params }: PageProps<"/admin/directories/orders/[id]">) {
  const { id } = await params;
  await requireAdmin(`/admin/directories/orders/${id}`);
  const data = await getAdminDirectoryOrder(id);
  if (!data) notFound();
  const { order: o, directories, v1 } = data;
  const s = orderStats(o);
  const nameOf = new Map(directories.map((d) => [d.id, d.name]));
  const inOrder = new Set(o.directory_order_items.map((i) => i.directory_id));
  const items = [...o.directory_order_items].sort((a, b) => (a.directories?.name ?? "").localeCompare(b.directories?.name ?? ""));
  const tasks = o.directory_order_tasks;
  const editable = o.status !== "pending" && o.status !== "failed";

  return (
    <>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/admin/directories/orders"><Icon name="arrowLeft" size={14} />Orders</Link>
      </nav>

      <header className={ui.head}>
        <div>
          <h1 className="ugc">{o.product_name}</h1>
          <p>{o.plan_name} · {planParts(o).join(", ")} · {formatMoney(o.amount_cents, o.currency)} · paid {day(o.paid_at)}</p>
        </div>
        <span className={styles.pill} data-status={s.late ? "late" : o.status}>{s.late ? "Late" : ORDER_LABEL[o.status]}</span>
      </header>

      <section className={styles.kpis} aria-label="Progress">
        <div><span>Directories submitted</span><strong>{s.sent}<small>/{items.length}</small></strong></div>
        <div><span>Live</span><strong>{s.live}</strong></div>
        <div><span>Profiles &amp; backlinks</span><strong>{s.tasksDone}<small>/{tasks.length}</small></strong></div>
        <div data-late={s.late || undefined}><span>Due</span><strong className={styles.kpiDate}>{s.open ? day(s.due) : ORDER_LABEL[o.status]}</strong></div>
      </section>

      <div className={styles.orderLayout}>
        <div className={styles.orderMain}>
          <section className={styles.block} aria-labelledby="dirs">
            <div className={styles.blockHead}>
              <h2 id="dirs">Directories <small>{items.length}</small></h2>
            </div>
            {items.length === 0 ? <p className={styles.empty}>No directories queued yet. Add one on the right.</p> : (
              <>
                <form id="bulk-items" action={bulkDirectoryOrderItems}>
                  <input type="hidden" name="order_id" value={o.id} />
                  <BulkBar formId="bulk-items" label="directories selected">
                    <select name="status" className="input" defaultValue="submitted" aria-label="New status">
                      {ITEM_STATUSES.map((st) => <option key={st} value={st}>{ITEM_LABEL[st]}</option>)}
                    </select>
                    <BulkButton value="status">Apply to selected</BulkButton>
                  </BulkBar>
                </form>
                <div className={ui.tableWrap}>
                  <table className={ui.table}>
                    <thead><tr><th className={styles.checkCol}><span className="sr-only">Select</span></th><th>Directory</th><th>Status</th><th>Update</th></tr></thead>
                    <tbody>
                      {items.map((i) => (
                        <tr key={i.directory_id}>
                          <td className={styles.checkCol}><input type="checkbox" name="ids" value={i.directory_id} form="bulk-items" className="bulk-check" aria-label={`Select ${i.directories?.name ?? "directory"}`} /></td>
                          <td>
                            <a href={i.directories?.url} target="_blank" rel="noopener noreferrer nofollow" className={styles.cellMain}>{i.directories?.name ?? "Removed"} <Icon name="external" size={11} /></a>
                            {i.listing_url && <a href={i.listing_url} target="_blank" rel="noopener noreferrer nofollow" className={styles.cellSub}>listing ↗</a>}
                          </td>
                          <td><span className={styles.pill} data-status={i.status}>{ITEM_LABEL[i.status]}</span></td>
                          <td>
                            <form action={updateDirectoryOrderItem} className={styles.rowForm}>
                              <input type="hidden" name="order_id" value={o.id} />
                              <input type="hidden" name="directory_id" value={i.directory_id} />
                              <select name="status" className="input" defaultValue={i.status} aria-label="Status">
                                {ITEM_STATUSES.map((st) => <option key={st} value={st}>{ITEM_LABEL[st]}</option>)}
                              </select>
                              <input name="listing_url" type="url" className="input" placeholder="https:// listing link" pattern="https://.*" maxLength={500} defaultValue={i.listing_url ?? ""} aria-label="Listing link" />
                              <button className="btn btn-ghost btn-sm">Save</button>
                            </form>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {!v1 && (
            <section className={styles.block} aria-labelledby="tasks">
              <div className={styles.blockHead}>
                <h2 id="tasks">Social profiles &amp; backlinks <small>{tasks.length}</small></h2>
              </div>
              {tasks.length > 0 && (
                <>
                  <form id="bulk-tasks" action={bulkDirectoryOrderTasks}>
                    <input type="hidden" name="order_id" value={o.id} />
                    <BulkBar formId="bulk-tasks" label="tasks selected">
                      <select name="status" className="input" defaultValue="in_progress" aria-label="New status">
                        {TASK_STATUSES.map((st) => <option key={st} value={st}>{TASK_LABEL[st]}</option>)}
                      </select>
                      <BulkButton value="status">Apply to selected</BulkButton>
                    </BulkBar>
                  </form>
                  <div className={ui.tableWrap}>
                    <table className={ui.table}>
                      <thead><tr><th className={styles.checkCol}><span className="sr-only">Select</span></th><th>Task</th><th>Status</th><th>Update</th></tr></thead>
                      <tbody>
                        {tasks.map((t) => (
                          <tr key={t.id}>
                            <td className={styles.checkCol}><input type="checkbox" name="ids" value={t.id} form="bulk-tasks" className="bulk-check" aria-label={`Select ${t.label}`} /></td>
                            <td><small className={styles.kind}>{KIND_LABEL[t.kind]}</small><span className={`${styles.cellMain} ugc`}>{t.label}</span></td>
                            <td><span className={styles.pill} data-status={t.status}>{TASK_LABEL[t.status]}</span></td>
                            <td>
                              <form action={updateDirectoryOrderTask} className={styles.rowForm}>
                                <input type="hidden" name="id" value={t.id} />
                                <input type="hidden" name="order_id" value={o.id} />
                                <input type="hidden" name="label" value={t.label} />
                                <select name="status" className="input" defaultValue={t.status} aria-label="Status">
                                  {TASK_STATUSES.map((st) => <option key={st} value={st}>{TASK_LABEL[st]}</option>)}
                                </select>
                                <input name="result_url" type="url" className="input" placeholder="https:// result link" pattern="https://.*" maxLength={500} defaultValue={t.result_url ?? ""} aria-label="Result link" />
                                <select name="link_type" className="input" defaultValue={t.link_type ?? ""} aria-label="Link type">
                                  <option value="">n/a</option>
                                  <option value="dofollow">Dofollow</option>
                                  <option value="nofollow">Nofollow</option>
                                </select>
                                <button className="btn btn-ghost btn-sm">Save</button>
                              </form>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              <form action={addDirectoryOrderTask} className={styles.addRow}>
                <input type="hidden" name="order_id" value={o.id} />
                <select name="kind" className="input" aria-label="Type">{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
                <input name="label" className="input" required maxLength={80} placeholder="Add a social profile or backlink, e.g. LinkedIn page" aria-label="Task" />
                <button className="btn btn-ghost btn-sm"><Icon name="plus" size={14} />Add</button>
              </form>
            </section>
          )}
        </div>

        <aside className={styles.orderSide}>
          <section className={styles.card}>
            <h2>Status</h2>
            {editable ? (
              <form action={updateDirectoryOrder} className={styles.stack}>
                <input type="hidden" name="id" value={o.id} />
                <label>Order status
                  <select name="status" className="input" defaultValue={o.status}>
                    <option value="paid">{ORDER_LABEL.paid}</option>
                    <option value="in_progress">{ORDER_LABEL.in_progress}</option>
                    <option value="done">Done (emails the report)</option>
                    <option value="refunded">{ORDER_LABEL.refunded}</option>
                  </select>
                </label>
                <label>Note to the maker <small>shown on their order</small>
                  <textarea name="admin_note" className="input" rows={3} maxLength={500} defaultValue={o.admin_note ?? ""} />
                </label>
                <button className="btn btn-primary btn-sm">Save</button>
              </form>
            ) : <p className="muted">Unpaid orders can&apos;t be changed.</p>}
          </section>

          <section className={styles.card}>
            <h2>Brief</h2>
            <dl className={styles.facts}>
              <div><dt>Website</dt><dd><a href={o.product_url} target="_blank" rel="noopener noreferrer nofollow">{o.product_url}</a></dd></div>
              <div><dt>Tagline</dt><dd className="ugc">{o.tagline}</dd></div>
              <div><dt>Description</dt><dd className="ugc">{o.description}</dd></div>
              <div><dt>Email</dt><dd>{o.contact_email}</dd></div>
              {o.notes && <div><dt>Maker notes</dt><dd className="ugc">{o.notes}</dd></div>}
              {(o.skipped_directories?.length ?? 0) > 0 && (
                <div><dt>Don&apos;t list on</dt><dd>{o.skipped_directories!.map((d) => nameOf.get(d) ?? "Removed directory").join(", ")}</dd></div>
              )}
            </dl>
          </section>

          <section className={styles.card}>
            <h2>Add a directory</h2>
            <form action={addDirectoryOrderItem} className={styles.stack}>
              <input type="hidden" name="order_id" value={o.id} />
              <select name="directory_id" className="input" required defaultValue="" aria-label="Directory">
                <option value="" disabled>Pick one…</option>
                {directories.filter((d) => !inOrder.has(d.id)).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <button className="btn btn-ghost btn-sm"><Icon name="plus" size={14} />Add to order</button>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
