import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { getAdminDirectoryPackages, requireAdmin } from "@/lib/admin";
import { PlanForm } from "../plan-form";
import ui from "@/components/console.module.css";
import styles from "../../directories.module.css";

// Per-visitor page (session): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Add a package" };

export default async function NewPackagePage() {
  await requireAdmin("/admin/directories/packages/new");
  const { plans } = await getAdminDirectoryPackages();
  return (
    <>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/admin/directories/packages"><Icon name="arrowLeft" size={14} />Packages</Link>
      </nav>
      <header className={ui.head}>
        <div>
          <h1>Add a package</h1>
          <p>Set the price and what&apos;s included, then tick &ldquo;On sale&rdquo;.</p>
        </div>
      </header>
      <section className={`panel ${styles.block}`} style={{ maxWidth: 820 }}>
        <PlanForm key={plans.length} />
      </section>
    </>
  );
}
