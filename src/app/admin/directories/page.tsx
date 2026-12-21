import type { Metadata } from "next";
import Link from "next/link";
import { bulkDirectories } from "@/app/admin/actions";
import { BulkBar, BulkButton } from "@/components/bulk-bar";
import { Icon } from "@/components/icon";
import { getAdminDirectories, requireAdmin } from "@/lib/admin";
import { COST_LABEL, DIRECTORY_GROUPS, LINK_LABEL, type DirectoryGroup } from "@/lib/directories";
import ui from "@/components/console.module.css";
import styles from "./directories.module.css";

// Per-visitor page (session): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Directories" };

type Filter = DirectoryGroup | "all" | "hidden";

/** Every directory as a table: filter by category, select many to show/hide/delete, a row opens its edit page. */
export default async function AdminDirectoriesPage({ searchParams }: PageProps<"/admin/directories">) {
  await requireAdmin("/admin/directories");
  const sp = await searchParams;
  const f = typeof sp.group === "string" ? sp.group : "all";
  const filter: Filter = f === "hidden" || f in DIRECTORY_GROUPS ? (f as Filter) : "all";
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase().slice(0, 60) : "";
  const { rows, missing } = await getAdminDirectories();
  const active = rows.filter((r) => r.is_active).length;
  const tracked = rows.reduce((n, r) => n + r.submissions, 0);
  const match = (fl: Filter, r: (typeof rows)[number]) => (fl === "all" ? true : fl === "hidden" ? !r.is_active : r.category === fl);
  const shown = rows.filter((r) => match(filter, r) && (!q || r.name.toLowerCase().includes(q) || r.slug.includes(q)));
  const href = (fl: Filter) => (fl === "all" ? "/admin/directories" : `/admin/directories?group=${fl}`);

  return (
    <>
      <header className={ui.head}>
        <div>
          <h1>Directories</h1>
          <p>{rows.length} directories, {active} shown on the site. Makers have marked {tracked} submissions.</p>
        </div>
        <div className={styles.headActions}>
          <Link href="/admin/directories/new" className="btn btn-primary btn-sm"><Icon name="plus" size={14} />Add directory</Link>
          <Link href="/admin/directories/orders" className="btn btn-ghost btn-sm"><Icon name="wallet" size={14} />Orders</Link>
          <Link href="/admin/directories/packages" className="btn btn-ghost btn-sm"><Icon name="gift" size={14} />Packages</Link>
        </div>
      </header>

      {missing && <p className="notice" role="alert">Run migration 0024 to manage directories here.</p>}

      <nav className={styles.tabs} aria-label="Category">
        {(["all", ...Object.keys(DIRECTORY_GROUPS), "hidden"] as Filter[]).map((fl) => (
          <Link key={fl} href={href(fl)} aria-current={fl === filter ? "page" : undefined}>
            {fl === "all" ? "All" : fl === "hidden" ? "Hidden" : DIRECTORY_GROUPS[fl]} <small>{rows.filter((r) => match(fl, r)).length}</small>
          </Link>
        ))}
      </nav>

      <form className={styles.search} role="search">
        {filter !== "all" && <input type="hidden" name="group" value={filter} />}
        <Icon name="search" size={15} />
        <input name="q" className="input" defaultValue={q} placeholder="Search by name or slug" aria-label="Search directories" />
      </form>

      {shown.length === 0 ? <p className={styles.empty}>No directories here.</p> : (
        <>
          <form id="bulk-dirs" action={bulkDirectories}>
            <BulkBar formId="bulk-dirs" label="directories selected">
              <BulkButton value="show"><Icon name="eye" size={14} />Show on site</BulkButton>
              <BulkButton value="hide">Hide from site</BulkButton>
              <BulkButton value="delete" danger confirm="Delete the selected directories? Makers' board progress on them is removed too. Any used in a paid order are hidden instead, so those orders keep them. This can't be undone.">
                <Icon name="trash" size={14} />Delete
              </BulkButton>
            </BulkBar>
          </form>

          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th className={styles.checkCol}><span className="sr-only">Select</span></th>
                  <th>Directory</th>
                  <th>Category</th>
                  <th>Cost</th>
                  <th className={ui.num}>DR</th>
                  <th>Link</th>
                  <th className={ui.num}>Makers</th>
                  <th>Site</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={d.id} className={d.is_active ? undefined : styles.rowOff}>
                    <td className={styles.checkCol}><input type="checkbox" name="ids" value={d.id} form="bulk-dirs" className="bulk-check" aria-label={`Select ${d.name}`} /></td>
                    <td>
                      <Link href={`/admin/directories/${d.id}`} className={styles.nameCell}>
                        <span className={`${styles.code} ${styles.small}`} aria-hidden="true">{d.code}</span>
                        <span className={styles.rowLink}><strong>{d.name}</strong><small>{d.url.replace(/^https:\/\//, "")}</small></span>
                      </Link>
                    </td>
                    <td>{DIRECTORY_GROUPS[d.category]}</td>
                    <td>{COST_LABEL[d.cost]}</td>
                    <td className={ui.num}>{d.dr ?? "—"}</td>
                    <td>{d.link_type ? LINK_LABEL[d.link_type] : "—"}</td>
                    <td className={ui.num}>{d.submissions}</td>
                    <td><span className={styles.pill} data-status={d.is_active ? "on" : "off"}>{d.is_active ? "Shown" : "Hidden"}</span></td>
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
