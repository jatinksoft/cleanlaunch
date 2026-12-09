"use client";

import { useActionState, useState } from "react";
import { saveEmailSettings, sendTestEmail, type EmailSettingsState } from "./actions";
import { EMAIL_PROVIDERS, EMAIL_PROVIDER_IDS, SMTP_PORTS, SMTP_PRESETS, type EmailProvider, type EmailSettingsRow } from "@/lib/email-providers";
import { Icon } from "@/components/icon";
import styles from "@/components/console.module.css";

function Status({ state }: { state: EmailSettingsState }) {
  if (state.error) return <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)", overflowWrap: "anywhere" }}>{state.error}</p>;
  if (state.ok) return <p role="status" className="with-icon" style={{ color: "var(--success)", fontSize: "var(--text-sm)" }}><Icon name="check" size={14} />{state.ok}</p>;
  return null;
}

export function EmailSettingsForm({ row, updatedAgo }: { row: EmailSettingsRow | null; updatedAgo: string | null }) {
  const [state, action, pending] = useActionState<EmailSettingsState, FormData>(saveEmailSettings, {});
  const [provider, setProvider] = useState<EmailProvider>(row?.provider ?? "resend");
  const meta = EMAIL_PROVIDERS[provider];
  const isSmtp = provider === "smtp";
  const [smtpHost, setSmtpHost] = useState(row?.smtp_host ?? "smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState(String(row?.smtp_port ?? 465));
  const [smtpUser, setSmtpUser] = useState(row?.smtp_user ?? "");
  const preset = SMTP_PRESETS.find((p) => p.host && p.host === smtpHost) ?? SMTP_PRESETS[SMTP_PRESETS.length - 1];
  // The stored secret belongs to one account: a new provider, server or login needs it re-entered.
  const keyRequired =
    !row || row.provider !== provider || (isSmtp && (row.smtp_host !== smtpHost.trim().toLowerCase() || row.smtp_user !== smtpUser.trim()));

  return (
    <form action={action} className={`panel ${styles.planCard}`} data-paused={(row && !row.is_active) || undefined}>
      <input type="hidden" name="updated_at" value={row?.updated_at ?? ""} />
      <header className={styles.planHead}>
        <div>
          <h2>Provider settings</h2>
          <small className="muted">{updatedAgo ? `Updated ${updatedAgo}` : "Not set up yet"}</small>
        </div>
        <label className={styles.toggle}>
          <input type="checkbox" name="active" defaultChecked={row?.is_active ?? true} />
          <span>Enabled</span>
        </label>
      </header>

      <div className={styles.planGrid}>
        <div className="field">
          <label htmlFor="em-provider">Provider</label>
          <select id="em-provider" name="provider" className="input" value={provider} onChange={(e) => setProvider(e.target.value as EmailProvider)}>
            {EMAIL_PROVIDER_IDS.map((id) => <option key={id} value={id}>{EMAIL_PROVIDERS[id].label}</option>)}
          </select>
          <small><a href={meta.docs} target="_blank" rel="noreferrer noopener">{isSmtp ? "How to make a Gmail app password ↗" : `Get a ${meta.label} key ↗`}</a></small>
        </div>
        <div className="field">
          <label htmlFor="em-key">{meta.keyLabel}</label>
          <input
            id="em-key" name="api_key" className="input" type="password" autoComplete="off" spellCheck={false}
            required={keyRequired} maxLength={512}
            placeholder={keyRequired ? meta.keyHint : `•••• ${row?.key_hint} (leave blank to keep)`}
          />
        </div>
      </div>

      {isSmtp && (
        <>
          <div className={styles.planGrid}>
            <div className="field">
              <label htmlFor="em-preset">Mailbox</label>
              <select
                id="em-preset" className="input" value={preset.id}
                onChange={(e) => {
                  const p = SMTP_PRESETS.find((x) => x.id === e.target.value)!;
                  setSmtpHost(p.host);
                  setSmtpPort(String(p.port));
                }}
              >
                {SMTP_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="em-user">Username</label>
              <input id="em-user" name="smtp_user" className="input" required maxLength={200} autoComplete="off" placeholder="you@gmail.com" value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} />
            </div>
          </div>
          <div className={styles.planGrid}>
            <div className="field">
              <label htmlFor="em-host">SMTP server</label>
              <input id="em-host" name="smtp_host" className="input" required maxLength={253} placeholder="smtp.yourhost.com" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="em-port">Port</label>
              <select id="em-port" name="smtp_port" className="input" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)}>
                {SMTP_PORTS.map((p) => <option key={p} value={p}>{p}{p === 465 ? " (SSL/TLS)" : " (STARTTLS)"}</option>)}
              </select>
            </div>
          </div>
          <p className={styles.planPreview} style={{ alignItems: "flex-start" }}><Icon name="info" size={14} />{preset.note}</p>
        </>
      )}

      {provider === "mailgun" && (
        <div className={styles.planGrid}>
          <div className="field">
            <label htmlFor="em-domain">Sending domain</label>
            <input id="em-domain" name="mailgun_domain" className="input" placeholder="mg.yourdomain.com" defaultValue={row?.mailgun_domain ?? ""} required maxLength={253} />
          </div>
          <div className="field">
            <label htmlFor="em-region">Region</label>
            <select id="em-region" name="mailgun_region" className="input" defaultValue={row?.mailgun_region ?? "us"}>
              <option value="us">US (api.mailgun.net)</option>
              <option value="eu">EU (api.eu.mailgun.net)</option>
            </select>
          </div>
        </div>
      )}

      <div className={styles.planGrid}>
        <div className="field">
          <label htmlFor="em-from">From</label>
          <input id="em-from" name="from_address" className="input" required maxLength={200} placeholder="CleanLaunch <hello@yourdomain.com>" defaultValue={row?.from_address ?? ""} />
          <small>Must be on a domain verified with {meta.label}.</small>
        </div>
        <div className="field">
          <label htmlFor="em-reply">Reply-to (optional)</label>
          <input id="em-reply" name="reply_to" className="input" type="text" maxLength={200} placeholder="support@yourdomain.com" defaultValue={row?.reply_to ?? ""} />
        </div>
      </div>

      <footer className={styles.planFoot}>
        <Status state={state} />
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Saving…" : "Save settings"}</button>
      </footer>
    </form>
  );
}

export function TestEmailButton() {
  const [state, action, pending] = useActionState<EmailSettingsState>(sendTestEmail, {});
  return (
    <form action={action} className={styles.planFoot} style={{ justifyContent: "flex-start" }}>
      <button type="submit" className="btn btn-ghost btn-sm" disabled={pending}>
        <Icon name="mail" size={14} />{pending ? "Sending…" : "Send me a test email"}
      </button>
      <Status state={state} />
    </form>
  );
}
