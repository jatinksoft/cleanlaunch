import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audienceCounts, campaignSiteUrl, getCampaignTemplates, globalDailyCap, type CampaignTemplate } from "@/lib/campaigns";
import { timeAgo } from "@/lib/format";
import { CampaignBuilder } from "./campaign-builder";
import { ResumeCampaign } from "./resume-campaign";
import consoleStyles from "@/components/console.module.css";
import styles from "./campaigns.module.css";

// Per-visitor page: rendered per request, never prerendered.
export const instant = false;
// Each "send next batch" call runs up to 20 emails ~0.5s apart.
export const maxDuration = 60;

export const metadata: Metadata = { title: "Campaigns" };

const TEMPLATE_TITLE: Record<string, string> = { "cl-campaign-announcement": "Announcement", "cl-campaign-waitlist-invite": "Join the waitlist", "cl-campaign-launch-invite": "Launch invite", "cl-campaign-whats-new": "What's new", "cl-campaign-offer": "Offer / sale" };

type Row = { id: string; name: string; template_alias: string; status: string; total: number; sent: number; failed: number; created_at: string; daily_limit?: number | null };

export default async function AdminCampaignsPage() {
  await requireAdmin("/admin/campaigns");
  const db = createAdminClient();
  const [templates, counts, recent] = await Promise.all([
    getCampaignTemplates().then((t) => ({ t, error: undefined as string | undefined })).catch((e: Error) => ({ t: [] as CampaignTemplate[], error: e.message })),
    audienceCounts().catch(() => ({ waitlist: 0, newsletter: 0, users: 0 })),
    db.from("email_campaigns").select("*").order("created_at", { ascending: false }).limit(25),
  ]);
  const missing = recent.error?.code === "42P01" || recent.error?.code === "PGRST205";
  const rows = (recent.data ?? []) as Row[];
  const hasAgent = !!process.env.ANTHROPIC_API_KEY;

  return (
    <>
      <div className={consoleStyles.head}>
        <div>
          <h1>Campaigns</h1>
          <p>Send a marketing email to people who asked to hear from Launchevo: pick who, write it, and choose when.</p>
        </div>
      </div>

      <div className={styles.why}>
        <div><b>Only people who said yes</b><span>Waitlist, newsletter, users, or your own opted-in list. Duplicates get one email.</span></div>
        <div><b>Unsubscribe built in</b><span>Every email has a one-click unsubscribe. Anyone who leaves is skipped forever.</span></div>
        <div><b>Safe pace</b><span>Goes out a few a day so a new domain stays out of spam. Test it in your inbox first.</span></div>
      </div>

      {missing && <p className="notice" role="alert">Run migration 0039 to turn on campaigns.</p>}

      {!missing && <CampaignBuilder hasAgent={hasAgent} siteUrl={campaignSiteUrl()} templates={templates.t} counts={counts} dailyCap={globalDailyCap()} templateError={templates.error ?? (templates.t.length ? undefined : "No published templates in Resend yet. Create one there (use {{{UNSUB_URL}}} for the unsubscribe link) and publish it.")} />}

      {rows.length > 0 && (
        <section className={styles.card}>
          <h2>Your campaigns</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Campaign</th><th>Status</th><th>Progress</th><th>Pace</th><th>Started</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => {
                  // "sent" only means nobody is left to try; with nothing delivered it really failed.
                  const status = r.status === "sent" && r.sent === 0 && r.failed > 0 ? "failed" : r.status;
                  const label = { sent: "Done", sending: r.daily_limit ? "Scheduled" : "Sending", cancelled: "Stopped", failed: "Failed" }[status] ?? status;
                  const pct = r.total ? Math.round(((r.sent + r.failed) / r.total) * 100) : 0;
                  return (
                  <tr key={r.id}>
                    <td>{r.name}<small>{TEMPLATE_TITLE[r.template_alias] ?? r.template_alias}</small></td>
                    <td><span className={styles.status} data-status={status}>{label}</span></td>
                    <td>
                      {r.sent} of {r.total} sent{r.failed > 0 && <small>{r.failed} failed</small>}
                      <div className={`${styles.bar} ${styles.mini}`}><span style={{ width: `${pct}%` }} /></div>
                    </td>
                    <td>{r.daily_limit ? `${r.daily_limit}/day` : "Now"}</td>
                    <td>{timeAgo(r.created_at)}</td>
                    <td>{r.status === "sending" && <ResumeCampaign id={r.id} total={r.total} label={r.daily_limit ? "Send today's share now" : "Resume"} />}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
