import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { EMAIL_PROVIDERS, EMAIL_SETTINGS_COLUMNS, type EmailSettingsRow } from "@/lib/email-providers";
import { hasServerEnv } from "@/lib/server-env";
import { timeAgo } from "@/lib/format";
import { Icon } from "@/components/icon";
import { EmailSettingsForm, TestEmailButton } from "./email-form";
import { SyncTemplatesButton, TemplateRowActions } from "./template-buttons";
import { TEMPLATES, TEMPLATE_IDS, resendAlias } from "@/lib/email-templates";
import { listRemoteTemplates, resendManagementKey, type RemoteTemplate } from "@/lib/resend-templates";
import styles from "@/components/console.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Email" };
export const maxDuration = 120; // template sync makes ~70 rate-limited calls to Resend

const CATEGORY_LABEL = { transactional: "Always sent", activity: "Opt-out", newsletter: "Newsletter" } as const;

export default async function AdminEmailPage() {
  await requireAdmin("/admin/email");
  const supabase = await createClient(); // RLS: admins only; the API key itself is never readable
  const { data, error } = await supabase.from("email_settings").select(EMAIL_SETTINGS_COLUMNS).maybeSingle<EmailSettingsRow>();
  // 42703 = column missing: 0017 ran but 0018 (SMTP columns) has not.
  const missing = error?.code === "42P01" || error?.code === "PGRST205" || error?.code === "42703";
  const envReady = hasServerEnv("RESEND_API_KEY", "EMAIL_FROM");

  // Template status from Resend (one list call). Errors are shown, never fatal.
  const resendKey = await resendManagementKey();
  let remote: Map<string, RemoteTemplate> | null = null;
  let remoteError: string | null = null;
  if (resendKey) {
    try { remote = await listRemoteTemplates(resendKey); } catch (e) { remoteError = e instanceof Error ? e.message : "Could not reach Resend"; }
  }
  const synced = remote ? TEMPLATE_IDS.filter((id) => remote.get(resendAlias(id))?.status === "published").length : 0;

  const inUse = data?.is_active
    ? { tone: "var(--success)", text: `${EMAIL_PROVIDERS[data.provider].label}, from ${data.from_address}` }
    : envReady
      ? { tone: "var(--warning)", text: "Resend from environment variables (fallback)" }
      : { tone: "var(--danger)", text: "Nothing. Emails are not being sent." };

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1>Email</h1>
          <p>Choose who delivers CleanLaunch emails (sign-up, password reset, notifications, newsletter). Switch any time, no deploy needed.</p>
        </div>
      </div>

      {missing && <p className="notice" role="alert">Run migrations 0017 and 0018 to manage email here. Until then emails use RESEND_API_KEY / EMAIL_FROM.</p>}
      {error && !missing && <p className="notice" role="alert">Could not load settings. Please retry.</p>}

      <div className={styles.plans}>
        <section className={`panel ${styles.planCard}`}>
          <header className={styles.planHead}>
            <div>
              <h2>Currently sending with</h2>
              <p className="with-icon" style={{ marginTop: "var(--space-2)" }}>
                <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 99, background: inUse.tone, flexShrink: 0 }} />
                <span className="ugc">{inUse.text}</span>
              </p>
            </div>
          </header>
          <ul className="muted" style={{ display: "grid", gap: "var(--space-2)", paddingLeft: "var(--space-5)", fontSize: "var(--text-sm)" }}>
            <li>Verify your sending domain with the provider first, or mail lands in spam.</li>
            <li>The API key is stored encrypted in Supabase Vault. It is never shown again, only its last 4 characters.</li>
            <li>Pausing (or no settings) falls back to RESEND_API_KEY + EMAIL_FROM from the environment.</li>
          </ul>
          <TestEmailButton />
        </section>

        {!missing && (
          <EmailSettingsForm
            key={data?.updated_at ?? "new"}
            row={data ?? null}
            updatedAgo={data?.updated_at ? timeAgo(data.updated_at) : null}
          />
        )}
      </div>
      <section className="panel" style={{ marginTop: "var(--space-6)", display: "grid", gap: "var(--space-4)" }} aria-labelledby="tpl-title">
        <header className={styles.planHead}>
          <div>
            <h2 id="tpl-title" style={{ fontSize: "var(--text-lg)", fontWeight: 800 }}>Email templates ({TEMPLATE_IDS.length})</h2>
            <p className="muted" style={{ fontSize: "var(--text-sm)", marginTop: "var(--space-1)", maxWidth: "70ch" }}>
              Hosted in Resend: edit the wording and design in Resend → Templates and publish; changes go live on the next send.
              Keep the {"{{{VARIABLES}}}"}. With another provider, or if a template is missing, the built-in design is sent instead.
            </p>
            {remote && <p style={{ fontSize: "var(--text-sm)", marginTop: "var(--space-2)" }}><strong>{synced}</strong> of {TEMPLATE_IDS.length} published in Resend.</p>}
            {!resendKey && <p className="muted" style={{ fontSize: "var(--text-sm)", marginTop: "var(--space-2)" }}>No Resend key yet: emails use the built-in designs.</p>}
            {remoteError && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)", marginTop: "var(--space-2)" }}>{remoteError}</p>}
          </div>
          <SyncTemplatesButton disabled={!resendKey} />
        </header>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Email</th><th>Type</th><th>In Resend</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
            <tbody>
              {TEMPLATE_IDS.map((id) => {
                const t = remote?.get(resendAlias(id));
                return (
                  <tr key={id}>
                    <td><strong>{TEMPLATES[id].name}</strong><br /><code className="muted" style={{ fontSize: "var(--text-xs)" }}>{resendAlias(id)}</code></td>
                    <td><span className="badge">{CATEGORY_LABEL[TEMPLATES[id].category]}</span></td>
                    <td>{!remote ? "–" : t ? <span className="badge" data-status={t.status === "published" ? "approved" : "pending"}>{t.status}</span> : <span className="muted">missing</span>}</td>
                    <td><TemplateRowActions id={id} canReset={Boolean(resendKey)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <p className="muted with-icon" style={{ fontSize: "var(--text-xs)", marginTop: "var(--space-4)" }}>
        <Icon name="info" size={14} />Supported: {Object.values(EMAIL_PROVIDERS).map((p) => p.label).join(", ")}. API providers are called over REST; SMTP always uses TLS.
      </p>
    </>
  );
}
