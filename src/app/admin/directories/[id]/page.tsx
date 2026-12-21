import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteDirectory, setDirectoryActive } from "@/app/admin/actions";
import { Icon } from "@/components/icon";
import { getAdminDirectories, requireAdmin } from "@/lib/admin";
import { COST_LABEL, DIRECTORY_GROUPS } from "@/lib/directories";
import { ConfirmButton } from "../confirm-button";
import { DirectoryForm } from "../directory-form";
import ui from "@/components/console.module.css";
import styles from "../directories.module.css";

// Per-visitor page (session): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Edit directory" };

/** One directory on its own page: the edit form, plus show/hide and delete. */
export default async function AdminDirectoryPage({ params }: PageProps<"/admin/directories/[id]">) {
  const { id } = await params;
  await requireAdmin(`/admin/directories/${id}`);
  const { rows } = await getAdminDirectories();
  const d = rows.find((r) => r.id === id);
  if (!d) notFound();

  return (
    <>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/admin/directories"><Icon name="arrowLeft" size={14} />Directories</Link>
      </nav>
      <header className={ui.head}>
        <div className={styles.nameCell}>
          <span className={styles.code} aria-hidden="true">{d.code}</span>
          <div>
            <h1>{d.name}</h1>
            <p>{DIRECTORY_GROUPS[d.category]} · {COST_LABEL[d.cost]} · {d.submissions} makers tracking it</p>
          </div>
        </div>
        <span className={styles.pill} data-status={d.is_active ? "on" : "off"}>{d.is_active ? "Shown on site" : "Hidden"}</span>
      </header>

      <div className={styles.orderLayout}>
        <section className={`panel ${styles.block}`}>
          {/* Keyed on updated_at: after a save it remounts with the fresh row (and its new lock value). */}
          <DirectoryForm key={d.updated_at} dir={d} />
        </section>
        <aside className={styles.orderSide}>
          <section className={styles.card}>
            <h2>Actions</h2>
            <div className={styles.stack}>
              <form action={setDirectoryActive}>
                <input type="hidden" name="id" value={d.id} />
                <input type="hidden" name="active" value={d.is_active ? "0" : "1"} />
                <button className="btn btn-ghost btn-sm"><Icon name="eye" size={14} />{d.is_active ? "Hide from site" : "Show on site"}</button>
              </form>
              <a href={d.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-ghost btn-sm"><Icon name="external" size={14} />Open site</a>
              <Link href={`/directories/${d.slug}`} target="_blank" className="btn btn-ghost btn-sm">Public page</Link>
              <form action={deleteDirectory}>
                <input type="hidden" name="id" value={d.id} />
                <input type="hidden" name="back" value="1" />
                <ConfirmButton message={`Delete ${d.name}? ${d.submissions} makers' progress on it will be removed too. If a paid order uses it, it is hidden instead.`}>
                  <Icon name="trash" size={14} />Delete
                </ConfirmButton>
              </form>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
