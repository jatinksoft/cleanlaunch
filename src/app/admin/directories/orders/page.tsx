import type { Metadata } from "next";
import Link from "next/link";
import { bulkDirectoryOrders } from "@/app/admin/actions";
import { BulkBar, BulkButton } from "@/components/bulk-bar";
import { Icon } from "@/components/icon";
import { getAdminDirectoryOrders, requireAdmin } from "@/lib/admin";
import { orderStats } from "./stats";
import { ORDER_LABEL, planParts } from "@/lib/directory-service";
import { formatMoney } from "@/lib/format";
import { CURRENCY } from "@/lib/pricing";
import ui from "@/components/console.module.css";
import styles from "../directories.module.css";

// Per-visitor page (session): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Submission orders" };

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric" }) : "—");
const FILTERS = { open: "Open", late: "Late", done: "Done", refunded: "Refunded", all: "All" } as const;
type Filter = keyof typeof FILTERS;

export default async function AdminDirectoryOrdersPage({ searchParams }: PageProps<"/admin/directories/orders">) {
  await requireAdmin("/admin/directories/orders");
  const q = (await searchParams).status;
  const filter: Filter = typeof q === "string" && q in FILTERS ? (q as Filter) : "open";
  const { orders, missing } = await getAdminDirectoryOrders();
  const rows = orders.map((o) => ({ o, s: orderStats(o) }));
  const match = (f: Filter, r: (typeof rows)[number]) =>
    f === "all" ? true : f === "open" ? r.s.open : f === "late" ? r.s.late : r.o.status === f;
  const shown = rows.filter((r) => match(filter, r));
  const revenue = orders.filter((o) => o.status !== "refunded").reduce((n, o) => n + o.amount_cents, 0);

  return (
    <>
      <header className={ui.head}>
        <div>
          <h1>Submission orders</h1>
          <p>{rows.filter((r) => r.s.open).length} open · {rows.filter((r) => r.s.late).length} late · {formatMoney(revenue, CURRENCY)} received.</p>
        </div>
        <div className={styles.headActions}>
          <Link href="/admin/directories/packages" className="btn btn-ghost btn-sm"><Icon name="gift" size={14} />Packages</Link>
          <Link href="/directories/autosubmit" className="btn btn-ghost btn-sm" target="_blank">View public page</Link>
        </div>
      </header>

      {missing && <p className="notice" role="alert">Run migration 0026 to sell submission packages.</p>}

      <nav className={styles.tabs} aria-label="Filter orders">
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Link key={f} href={f === "open" ? "/admin/directories/orders" : `/admin/directories/orders?status=${f}`} aria-current={f === filter ? "page" : undefined}>
            {FILTERS[f]} <small>{rows.filter((r) => match(f, r)).length}</small>
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <p className={styles.empty}>{orders.length === 0 ? "No paid orders yet." : `No ${FILTERS[filter].toLowerCase()} orders.`}</p>
      ) : (
        <>
          <form id="bulk-orders" action={bulkDirectoryOrders}>
            <BulkBar formId="bulk-orders" label="orders selected">
              <select name="status" className="input" defaultValue="in_progress" aria-label="New status">
                <option value="in_progress">{ORDER_LABEL.in_progress}</option>
                <option value="done">Done (emails each maker)</option>
                <option value="paid">{ORDER_LABEL.paid}</option>
              </select>
              <BulkButton value="status" confirm="Change the status of the selected orders?">Apply</BulkButton>
            </BulkBar>
          </form>

          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th className={styles.checkCol}><span className="sr-only">Select</span></th>
                  <th>Product</th>
                  <th>Package</th>
                  <th className={ui.num}>Progress</th>
                  <th>Paid</th>
                  <th>Due</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ o, s }) => (
                  <tr key={o.id} data-late={s.late || undefined}>
                    <td className={styles.checkCol}><input type="checkbox" name="ids" value={o.id} form="bulk-orders" className="bulk-check" aria-label={`Select ${o.product_name}`} /></td>
                    <td>
                      <Link href={`/admin/directories/orders/${o.id}`} className={styles.rowLink}>
                        <strong className="ugc">{o.product_name}</strong>
                        <small>{o.contact_email}</small>
                      </Link>
                    </td>
                    <td><span className={styles.cellMain}>{o.plan_name}</span><small className={styles.cellSub}>{planParts(o).join(" · ")}</small></td>
                    <td className={ui.num}>
                      <span className={styles.meter} aria-hidden="true"><i style={{ width: `${(100 * s.done) / Math.max(1, s.total)}%` }} /></span>
                      <strong>{s.done}/{s.total}</strong><small className={styles.cellSub}>{s.live} live</small>
                    </td>
                    <td>{day(o.paid_at)}<small className={styles.cellSub}>{formatMoney(o.amount_cents, o.currency)}</small></td>
                    <td className={s.late ? styles.late : undefined}>{s.open ? day(s.due) : "—"}</td>
                    <td><span className={styles.pill} data-status={s.late ? "late" : o.status}>{s.late ? "Late" : ORDER_LABEL[o.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
