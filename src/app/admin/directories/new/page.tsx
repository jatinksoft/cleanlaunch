import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { getAdminDirectories, requireAdmin } from "@/lib/admin";
import { DirectoryForm } from "../directory-form";
import ui from "@/components/console.module.css";
import styles from "../directories.module.css";

// Per-visitor page (session): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Add a directory" };

export default async function NewDirectoryPage() {
  await requireAdmin("/admin/directories/new");
  const { rows } = await getAdminDirectories();
  return (
    <>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/admin/directories"><Icon name="arrowLeft" size={14} />Directories</Link>
      </nav>
      <header className={ui.head}>
        <div>
          <h1>Add a directory</h1>
          <p>It shows on the public board once saved with &ldquo;Show on site&rdquo; ticked.</p>
        </div>
      </header>
      <section className={`panel ${styles.block}`} style={{ maxWidth: 820 }}>
        {/* Keyed on the count: a successful add remounts it with empty fields for the next one. */}
        <DirectoryForm key={rows.length} />
      </section>
    </>
  );
}
