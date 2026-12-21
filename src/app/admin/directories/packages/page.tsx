import type { Metadata } from "next";
import Link from "next/link";
import { bulkDirectoryPlans, bulkGrowthTargets, saveGrowthTarget } from "@/app/admin/actions";
import { BulkBar, BulkButton } from "@/components/bulk-bar";
import { Icon } from "@/components/icon";
import { getAdminDirectoryPackages, requireAdmin } from "@/lib/admin";
import { KIND_LABEL, planParts, type TaskKind } from "@/lib/directory-service";
import { formatMoney } from "@/lib/format";
import { CURRENCY } from "@/lib/pricing";
import ui from "@/components/console.module.css";
import styles from "../directories.module.css";

// Per-visitor page (session): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Submission packages" };

const KINDS = Object.keys(KIND_LABEL) as TaskKind[];

/** What the done-for-you service sells (packages) and the social/backlink sources orders draw from. */
export default async function AdminDirectoryPackagesPage() {
  await requireAdmin("/admin/directories/packages");
  const { plans, targets, missing, v1 } = await getAdminDirectoryPackages();

  return (
    <>
      <header className={ui.head}>
        <div>
          <h1>Submission packages</h1>
          <p>{plans.filter((p) => p.is_active).length} of {plans.length} packages on sale · {targets.filter((t) => t.is_active).length} active sources. Past orders keep the price they paid.</p>
        </div>
        <div className={styles.headActions}>
          <Link href="/admin/directories/packages/new" className="btn btn-primary btn-sm"><Icon name="plus" size={14} />Add package</Link>
          <Link href="/admin/directories/orders" className="btn btn-ghost btn-sm"><Icon name="wallet" size={14} />Orders</Link>
          <Link href="/directories/autosubmit" className="btn btn-ghost btn-sm" target="_blank">View public page</Link>
        </div>
      </header>

      {missing && <p className="notice" role="alert">Run migration 0026 to sell submission packages.</p>}
      {!missing && v1 && <p className="notice" role="alert">Run migration 0027 to add social profiles and backlinks to packages.</p>}

      <section className={styles.block} aria-labelledby="plans">
        <div className={styles.blockHead}><h2 id="plans">Packages <small>{plans.length}</small></h2></div>
        {plans.length === 0 ? <p className={styles.empty}>No packages yet. Add one to start selling.</p> : (
          <>
            <form id="bulk-plans" action={bulkDirectoryPlans}>
              <BulkBar formId="bulk-plans" label="packages selected">
                <BulkButton value="on">Put on sale</BulkButton>
                <BulkButton value="off">Take off sale</BulkButton>
              </BulkBar>
            </form>
            <div className={ui.tableWrap}>
              <table className={ui.table}>
                <thead><tr><th className={styles.checkCol}><span className="sr-only">Select</span></th><th>Package</th><th>Includes</th><th className={ui.num}>Price</th><th className={ui.num}>Delivery</th><th>Status</th></tr></thead>
                <tbody>
                  {plans.map((p) => (
                    <tr key={p.id} className={p.is_active ? undefined : styles.rowOff}>
                      <td className={styles.checkCol}><input type="checkbox" name="ids" value={p.id} form="bulk-plans" className="bulk-check" aria-label={`Select ${p.name}`} /></td>
                      <td><Link href={`/admin/directories/packages/${p.id}`} className={styles.rowLink}><strong>{p.name}</strong>{p.blurb && <small>{p.blurb}</small>}</Link></td>
                      <td>{planParts(p).join(" · ")}</td>
                      <td className={ui.num}><strong>{formatMoney(p.price_cents, CURRENCY)}</strong></td>
                      <td className={ui.num}>{p.delivery_days} days</td>
                      <td><span className={styles.pill} data-status={p.is_active ? "on" : "off"}>{p.is_active ? "On sale" : "Off"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {!v1 && !missing && (
        <section className={styles.block} aria-labelledby="targets">
          <div className={styles.blockHead}><h2 id="targets">Social platforms &amp; backlink sources <small>{targets.length}</small></h2></div>
          <p className="muted" style={{ fontSize: "var(--text-sm)", margin: 0 }}>New orders take the first active ones in this order. Add only sources you really work with (guest posts, podcasts, &ldquo;alternatives&rdquo; lists). Never paid link farms.</p>
          {targets.length > 0 && (
            <>
              <form id="bulk-targets" action={bulkGrowthTargets}>
                <BulkBar formId="bulk-targets" label="sources selected">
                  <BulkButton value="on">Turn on</BulkButton>
                  <BulkButton value="off">Turn off</BulkButton>
                  <BulkButton value="delete" danger confirm="Delete the selected sources? Orders that already use them keep their tasks.">
                    <Icon name="trash" size={14} />Delete
                  </BulkButton>
                </BulkBar>
              </form>
              <div className={ui.tableWrap}>
                <table className={ui.table}>
                  <thead><tr><th className={styles.checkCol}><span className="sr-only">Select</span></th><th>Source</th><th>Type</th><th>Note</th><th>Status</th></tr></thead>
                  <tbody>
                    {targets.map((t) => (
                      <tr key={t.id} className={t.is_active ? undefined : styles.rowOff}>
                        <td className={styles.checkCol}><input type="checkbox" name="ids" value={t.id} form="bulk-targets" className="bulk-check" aria-label={`Select ${t.name}`} /></td>
                        <td>{t.url ? <a href={t.url} target="_blank" rel="noopener noreferrer nofollow" className={styles.cellMain}>{t.name} <Icon name="external" size={11} /></a> : <span className={styles.cellMain}>{t.name}</span>}</td>
                        <td>{KIND_LABEL[t.kind]}</td>
                        <td className="muted">{t.note || "—"}</td>
                        <td><span className={styles.pill} data-status={t.is_active ? "on" : "off"}>{t.is_active ? "On" : "Off"}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <form action={saveGrowthTarget} className={styles.addRow}>
            <select name="kind" className="input" aria-label="Type">{KINDS.map((k) => <option key={k} value={k}>{k === "social" ? "Social platform" : "Backlink source"}</option>)}</select>
            <input name="name" className="input" required minLength={2} maxLength={60} placeholder="Name, e.g. SaaS Weekly guest post" aria-label="Name" />
            <input name="url" type="url" className="input" pattern="https://.*" maxLength={200} placeholder="https:// (optional)" aria-label="Website" />
            <input name="note" className="input" maxLength={200} placeholder="Note: DR 60, dofollow (optional)" aria-label="Note" />
            <button className="btn btn-ghost btn-sm"><Icon name="plus" size={14} />Add source</button>
          </form>
        </section>
      )}
    </>
  );
}
