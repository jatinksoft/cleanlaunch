import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin, getAdminCounts } from "@/lib/admin";
import { AdminNav } from "./admin-nav";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false } };

/** Sidebar badges stream in on their own, so the console and the page never wait for the counts. */
async function Nav() {
  const counts = await getAdminCounts();
  return <AdminNav pendingProducts={counts.pendingProducts} openOrders={counts.openOrders} />;
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();

  return (
    <div className={`container ${styles.shell}`} data-console>
      <aside className={styles.sidebar}>
        <p className={styles.sideTitle}>Admin console</p>
        <Suspense fallback={<AdminNav pendingProducts={0} openOrders={0} />}>
          <Nav />
        </Suspense>
      </aside>
      <div className={styles.main}>{children}</div>
    </div>
  );
}
