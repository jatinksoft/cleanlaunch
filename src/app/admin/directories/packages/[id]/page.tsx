import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteDirectoryPlan } from "@/app/admin/actions";
import { Icon } from "@/components/icon";
import { getAdminDirectoryPackages, requireAdmin } from "@/lib/admin";
import { planParts } from "@/lib/directory-service";
import { formatMoney } from "@/lib/format";
import { CURRENCY } from "@/lib/pricing";
import { ConfirmButton } from "../../confirm-button";
import { PlanForm } from "../plan-form";
import ui from "@/components/console.module.css";
import styles from "../../directories.module.css";

// Per-visitor page (session): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Edit package" };

export default async function AdminPackagePage({ params }: PageProps<"/admin/directories/packages/[id]">) {
  const { id } = await params;
  await requireAdmin(`/admin/directories/packages/${id}`);
  const { plans } = await getAdminDirectoryPackages();
  const p = plans.find((x) => x.id === id);
  if (!p) notFound();

  return (
    <>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link href="/admin/directories/packages"><Icon name="arrowLeft" size={14} />Packages</Link>
      </nav>
      <header className={ui.head}>
        <div>
          <h1>{p.name}</h1>
          <p>{planParts(p).join(" · ")} · {formatMoney(p.price_cents, CURRENCY)} · {p.delivery_days} days</p>
        </div>
        <span className={styles.pill} data-status={p.is_active ? "on" : "off"}>{p.is_active ? "On sale" : "Off"}</span>
      </header>
      <div className={styles.orderLayout}>
        <section className={`panel ${styles.block}`}>
          <PlanForm key={JSON.stringify(p)} plan={p} />
        </section>
        <aside className={styles.orderSide}>
          <section className={styles.card}>
            <h2>Danger zone</h2>
            <form action={deleteDirectoryPlan}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="back" value="1" />
              <ConfirmButton message={`Delete the ${p.name} package? Orders already paid are kept.`}><Icon name="trash" size={14} />Delete package</ConfirmButton>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
