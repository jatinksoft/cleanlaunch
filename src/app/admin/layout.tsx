import type { Metadata } from "next";
import { requireAdmin, getAdminCounts } from "@/lib/admin";
import { AdminNav } from "./admin-nav";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const counts = await getAdminCounts();

  return (
    <div className={`container ${styles.shell}`} data-console>
      <aside className={styles.sidebar}>
        <p className={styles.sideTitle}>Admin console</p>
        <AdminNav pendingProducts={counts.pendingProducts} />
      </aside>
      <div className={styles.main}>{children}</div>
    </div>
  );
}
