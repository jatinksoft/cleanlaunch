import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { requireAdmin } from "@/lib/admin";
import { campaignSiteUrl } from "@/lib/campaigns";
import { createClient } from "@/lib/supabase/server";
import styles from "@/components/console.module.css";

// Per-visitor page: rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Sign-up sources" };

type Total = { kind: "account" | "waitlist"; source: string; medium: string; campaign: string; signups: number; confirmed: number };

const RANGES = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["all", "All time"]] as const;
const LINKS = [["LinkedIn", "linkedin", "social"], ["X", "x", "social"], ["WhatsApp", "whatsapp", "social"], ["Reddit", "reddit", "community"], ["Email", "email", "email"], ["Google Ads", "google", "cpc"]] as const;

export default async function AdminSourcesPage({ searchParams }: PageProps<"/admin/sources">) {
  await requireAdmin("/admin/sources");
  const { days } = await searchParams;
  const range = RANGES.find(([key]) => key === days)?.[0] ?? "30";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("signup_source_totals", { p_days: range === "all" ? null : Number(range) });
  const missing = error?.code === "PGRST202" || error?.code === "42883";
  if (error && !missing) console.error("[admin.sources]", error.code, error.message);
  const rows = (data ?? []) as Total[];
  const sum = (kind: Total["kind"]) => rows.filter((r) => r.kind === kind).reduce((n, r) => n + Number(r.signups), 0);

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>Sign-up sources</h1>
          <p>Which links bring people who join. The first link someone used counts, for 30 days.</p>
        </div>
        <nav className={styles.filters} aria-label="Period">
          {RANGES.map(([key, label]) => <Link key={key} href={`/admin/sources?days=${key}`} className={`btn btn-sm ${key === range ? "btn-primary" : "btn-ghost"}`} aria-current={key === range ? "page" : undefined}>{label}</Link>)}
        </nav>
      </header>

      {missing && <p className="notice" role="alert">Run migration 0041 to start recording where sign-ups come from.</p>}
      {error && !missing && <p className="notice" role="alert">Could not load the numbers. Please refresh the page.</p>}

      <div className={styles.kpis}>
        <div className={styles.kpi}><span>Accounts</span><strong>{sum("account")}</strong></div>
        <div className={styles.kpi}><span>Waitlist</span><strong>{sum("waitlist")}</strong></div>
      </div>

      <div className={styles.tableWrap} style={{ margin: "var(--space-6) 0" }}>
        <table className={styles.table}>
          <thead><tr><th>Source</th><th>Medium</th><th>Campaign</th><th>Joined as</th><th className={styles.num}>Sign-ups</th><th className={styles.num}>Confirmed</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={[r.kind, r.source, r.medium, r.campaign].join("|")}>
                <td><strong>{r.source}</strong></td><td>{r.medium || "–"}</td><td>{r.campaign || "–"}</td>
                <td>{r.kind === "account" ? "Account" : "Waitlist"}</td><td className={styles.num}>{r.signups}</td><td className={styles.num}>{r.confirmed}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: "var(--space-8)" }}>No sign-ups recorded in this period.</td></tr>}
          </tbody>
        </table>
      </div>

      <section className={`panel ${styles.planCard}`} aria-labelledby="links">
        <h2 id="links">Links to share</h2>
        <p className="muted" style={{ marginBottom: "var(--space-3)" }}>Use the matching link in each place, and change “launch” to your own campaign name.</p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <tbody>
              {LINKS.map(([name, source, medium]) => {
                const link = `${campaignSiteUrl()}/?${new URLSearchParams({ utm_source: source, utm_medium: medium, utm_campaign: "launch" })}`;
                return <tr key={source}><th scope="row">{name}</th><td style={{ overflowWrap: "anywhere" }}><code>{link}</code></td><td><CopyButton text={link} /></td></tr>;
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
