import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { PREVIEW_COOKIE, PREVIEW_OFF } from "@/lib/prelaunch-gate";
import { timeAgo } from "@/lib/format";
import { Icon } from "@/components/icon";
import { togglePreview } from "./actions";
import { LaunchEmailForm, PrelaunchForm } from "./forms";
import styles from "@/components/console.module.css";

// Per-visitor page: rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Waitlist & pre-launch" };

type Row = { email: string; confirmed_at: string | null; unsubscribed_at: string | null; live_sent_at: string | null; created_at: string; referred_by: string | null };

export default async function AdminWaitlistPage() {
  await requireAdmin("/admin/waitlist");
  const supabase = await createClient();
  const head = () => supabase.from("waitlist").select("id", { count: "exact", head: true });
  const [settings, recent, total, confirmed, invited, unsub, toEmail, top, jar] = await Promise.all([
    supabase.from("site_settings").select("*").maybeSingle(),
    supabase.from("waitlist").select("email, confirmed_at, unsubscribed_at, live_sent_at, created_at, referred_by").order("created_at", { ascending: false }).limit(100),
    head(),
    head().not("confirmed_at", "is", null),
    head().not("confirmed_at", "is", null).not("referred_by", "is", null),
    head().not("unsubscribed_at", "is", null),
    head().not("confirmed_at", "is", null).is("unsubscribed_at", null).is("live_sent_at", null),
    supabase.rpc("waitlist_top", { p_limit: 10 }),
    cookies(),
  ]);
  const missing = recent.error?.code === "42P01" || recent.error?.code === "PGRST205";
  const prelaunch = Boolean(settings.data?.prelaunch);
  const launchAt = (settings.data?.launch_at as string | null) ?? null;
  const asVisitor = jar.get(PREVIEW_COOKIE)?.value === PREVIEW_OFF;
  const rows = (recent.data ?? []) as Row[];
  const leaders = (top.data ?? []) as { email: string; referrals: number }[];

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1>Waitlist &amp; pre-launch</h1>
          <p>Show a landing page before launch, collect emails with invites, then email everyone on launch day.</p>
        </div>
        <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
          <Link href="/launch" className="btn btn-ghost btn-sm" target="_blank"><Icon name="external" size={14} />Open landing page</Link>
          {!missing && <a href="/admin/waitlist/export" className="btn btn-ghost btn-sm"><Icon name="upload" size={14} />Export CSV</a>}
        </div>
      </div>

      {missing && <p className="notice" role="alert">Run migration 0028 to turn on the waitlist and pre-launch mode.</p>}

      <div className={styles.kpis}>
        <div className={styles.kpi}><span>Signups</span><strong>{total.count ?? 0}</strong></div>
        <div className={styles.kpi}><span>Confirmed</span><strong>{confirmed.count ?? 0}</strong></div>
        <div className={styles.kpi}><span>Joined by invite</span><strong>{invited.count ?? 0}</strong></div>
        <div className={styles.kpi}><span>Unsubscribed</span><strong>{unsub.count ?? 0}</strong></div>
      </div>

      <section className={`panel ${styles.planCard}`} aria-labelledby="mode" style={{ margin: "var(--space-6) 0" }}>
        <header className={styles.planHead}>
          <div>
            <h2 id="mode" className="with-icon"><Icon name="rocket" size={18} />Pre-launch mode {prelaunch ? <span className="badge">On</span> : null}</h2>
            {settings.data?.updated_at && <p className="muted">Updated {timeAgo(settings.data.updated_at as string)}</p>}
          </div>
        </header>
        <PrelaunchForm key={`${prelaunch}:${launchAt}`} prelaunch={prelaunch} launchAt={launchAt} />
        <form action={togglePreview} style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap", marginTop: "var(--space-4)", paddingTop: "var(--space-4)", borderTop: "1px solid var(--border)" }}>
          <input type="hidden" name="on" value={asVisitor ? "1" : "0"} />
          <span className="muted" style={{ flex: 1, minWidth: 220 }}>
            {asVisitor ? "This browser sees what visitors see, for up to an hour." : "You see the full site even in pre-launch mode, on any device where you are logged in as an admin."}
          </span>
          <button className="btn btn-ghost btn-sm">{asVisitor ? "Back to the full site" : "See it as a visitor"}</button>
        </form>
      </section>

      <section className={`panel ${styles.planCard}`} aria-labelledby="live" style={{ marginBottom: "var(--space-6)" }}>
        <header className={styles.planHead}>
          <h2 id="live" className="with-icon"><Icon name="mail" size={18} />Launch day email</h2>
        </header>
        <p className="muted" style={{ marginBottom: "var(--space-3)" }}>Turn pre-launch mode off first, then send. Everyone gets it once; unsubscribed people are skipped.</p>
        <LaunchEmailForm pending={toEmail.count ?? 0} />
      </section>

      {leaders.length > 0 && (
        <section style={{ marginBottom: "var(--space-6)" }} aria-labelledby="top">
          <h2 id="top" style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-3)" }}>Top inviters</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>#</th><th>Email</th><th className={styles.num}>Confirmed friends</th></tr></thead>
              <tbody>{leaders.map((l, i) => <tr key={l.email}><td>{i + 1}</td><td>{l.email}</td><td className={styles.num}>{l.referrals}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}

      {!missing && (
        <section aria-labelledby="recent">
          <h2 id="recent" style={{ fontSize: "var(--text-lg)", marginBottom: "var(--space-3)" }}>Latest signups</h2>
          {rows.length === 0 ? <p className="muted">No signups yet. Share /launch to get the first ones.</p> : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr><th>Email</th><th>Status</th><th>Via invite</th><th>Joined</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.email}>
                      <td>{r.email}</td>
                      <td>{r.unsubscribed_at ? "Unsubscribed" : r.live_sent_at ? "Launch email sent" : r.confirmed_at ? "Confirmed" : "Waiting confirm"}</td>
                      <td>{r.referred_by ? "Yes" : "No"}</td>
                      <td>{timeAgo(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
