import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { PLAN_COLUMNS, type PlanRow } from "@/lib/plans";
import { timeAgo } from "@/lib/format";
import { getKitOffer } from "@/lib/seo-kit";
import { KitForm } from "./kit-form";
import { PlanForm } from "./plan-form";
import { setListingPolicy } from "@/app/admin/actions";
import { Icon } from "@/components/icon";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Pricing" };

const ORDER: PlanRow["kind"][] = ["premium", "ad_feed", "ad_sidebar"];

export default async function AdminPricingPage() {
  await requireAdmin("/admin/pricing");
  // Read through RLS (not the cache) so admins always edit the latest row + its updated_at lock.
  const supabase = await createClient();
  const [{ data, error }, { data: settings }, { count: waiting }, kit] = await Promise.all([
    supabase.from("plans").select(PLAN_COLUMNS),
    supabase.from("site_settings").select("require_plan, updated_at").maybeSingle(),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "awaiting_plan"),
    getKitOffer().catch(() => null),
  ]);
  const requirePlan = Boolean(settings?.require_plan);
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

      <section className={`panel ${styles.planCard}`} aria-labelledby="policy" style={{ marginBottom: "var(--space-6)" }}>
        <header className={styles.planHead}>
          <div>
            <h2 id="policy" className="with-icon"><Icon name="shield" size={18} />Listing policy</h2>
            {settings?.updated_at && <p className="muted">Updated {timeAgo(settings.updated_at)}</p>}
          </div>
        </header>
        {!settings ? (
          <p className="muted">Run migration 0020 to control this. Until then every approved product goes live for free.</p>
        ) : (
          <form action={setListingPolicy} style={{ display: "grid", gap: "var(--space-3)" }}>
            <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
              <input type="radio" name="require_plan" value="0" defaultChecked={!requirePlan} />
              <span><strong>Free listings</strong><br /><small className="muted">Approved products go live on the board right away. Premium is an optional upgrade.</small></span>
            </label>
            <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
              <input type="radio" name="require_plan" value="1" defaultChecked={requirePlan} />
              <span><strong>Plan required to go live</strong><br /><small className="muted">Approved products stay hidden everywhere until the maker buys Premium. Payment publishes them automatically. Products that are already live are not affected.</small></span>
            </label>
            <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
              <button className="btn btn-primary btn-sm">Save policy</button>
              {!!waiting && (
                <Link href="/admin/products?status=awaiting_plan" className="btn btn-ghost btn-sm">{waiting} waiting for a plan</Link>
              )}
            </div>
          </form>
        )}
      </section>

      <section className={`panel ${styles.planCard}`} aria-labelledby="kit" style={{ marginBottom: "var(--space-6)" }}>
        <header className={styles.planHead}>
          <div>
            <h2 id="kit" className="with-icon"><Icon name="rocket" size={18} />Paid SEO tools</h2>
            <p className="muted">Everyone can use every tool. A paid tool shows part of its result and locks the rest.</p>
          </div>
        </header>
        {!kit ? <p className="notice" role="alert">Could not load this setting. Please refresh the page.</p>
          : !kit.ready ? <p className="muted">Run migrations 0042 and 0043 to choose paid tools and a price.</p>
          : <KitForm key={`${kit.tools.join()}:${kit.price}:${kit.monthly}`} tools={kit.tools} price={kit.price} monthly={kit.monthly} />}
      </section>

      <div className={styles.plans}>
        {rows.map((r) => (
          <PlanForm key={`${r.kind}:${r.updated_at}`} plan={r} updatedAgo={r.updated_at ? timeAgo(r.updated_at) : null} />
        ))}
      </div>
    </>
  );
}
