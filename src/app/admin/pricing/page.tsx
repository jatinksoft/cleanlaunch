import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { PLAN_COLUMNS, type PlanRow } from "@/lib/plans";
import { timeAgo } from "@/lib/format";
import { PlanForm } from "./plan-form";
import styles from "@/components/console.module.css";

export const metadata: Metadata = { title: "Pricing" };

const ORDER: PlanRow["kind"][] = ["premium", "ad_feed", "ad_sidebar"];

export default async function AdminPricingPage() {
  await requireAdmin("/admin/pricing");
  // Read through RLS (not the cache) so admins always edit the latest row + its updated_at lock.
  const supabase = await createClient();
  const { data, error } = await supabase.from("plans").select(PLAN_COLUMNS);
  const rows = ((data ?? []) as PlanRow[]).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1>Pricing</h1>
          <p>Changes go live on the next page view. Payments already started keep the price they were created with.</p>
        </div>
        <Link href="/pricing" className="btn btn-ghost btn-sm" target="_blank">View public page</Link>
      </div>

      {error && <p className="notice" role="alert">{error.code === "42P01" || error.code === "PGRST205" ? "Run migration 0015 to manage pricing here. Until then the site uses the built-in default prices." : "Could not load plans. Please retry."}</p>}

      <div className={styles.plans}>
        {rows.map((r) => (
          <PlanForm key={`${r.kind}:${r.updated_at}`} plan={r} updatedAgo={r.updated_at ? timeAgo(r.updated_at) : null} />
        ))}
      </div>
    </>
  );
}
