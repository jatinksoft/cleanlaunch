import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasServerEnv } from "@/lib/server-env";
import type { EmailProvider } from "@/lib/email-providers";

export type EmailConfig = {
  provider: EmailProvider;
  apiKey: string;
  from: string;
  replyTo: string | null;
  mailgunDomain?: string | null;
  mailgunRegion?: "us" | "eu" | null;
  smtp?: { host: string; port: number; user: string } | null;
  source: "admin" | "env";
};

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  headers: Record<string, string>;
  idempotencyKey?: string;
  category: string;
};

export type DeliveryResult = { ok: boolean; status: number; detail?: string };

// ---------------------------------------------------------------- config
// Kept in memory (not the Next data cache: that would persist the API key to disk/CDN storage).
// One RPC per minute per server instance; the admin form clears it on save.
const TTL_MS = 60_000;
let memo: { at: number; value: Promise<EmailConfig | null> } | null = null;

export function clearEmailConfigCache() {
  memo = null;
}

export function getEmailConfig(): Promise<EmailConfig | null> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.value;
  const value = loadConfig();
  memo = { at: Date.now(), value };
  return value;
}

function envConfig(): EmailConfig | null {
  if (!hasServerEnv("RESEND_API_KEY", "EMAIL_FROM")) return null;
  return {
    provider: "resend",
    apiKey: process.env.RESEND_API_KEY!,
    from: process.env.EMAIL_FROM!,
    replyTo: process.env.SUPPORT_EMAIL || null,
    source: "env",
  };
}

async function loadConfig(): Promise<EmailConfig | null> {
  if (!hasServerEnv("SUPABASE_SECRET_KEY")) return envConfig();
  try {
    const { data, error } = await createAdminClient().rpc("email_provider_config").maybeSingle<{
      provider: EmailProvider; from_address: string; reply_to: string | null;
      mailgun_domain: string | null; mailgun_region: "us" | "eu" | null;
      smtp_host: string | null; smtp_port: number | null; smtp_user: string | null; api_key: string;
    }>();
    // Missing function (migration 0017 not run) or no active row: use the environment.
    if (error && error.code !== "PGRST202") console.error("[email] config", error.code, error.message);
    if (error || !data?.api_key) return envConfig();
    return {
      provider: data.provider,
      apiKey: data.api_key,
      from: data.from_address,
      replyTo: data.reply_to,
      mailgunDomain: data.mailgun_domain,
      mailgunRegion: data.mailgun_region,
      smtp: data.smtp_host && data.smtp_port && data.smtp_user ? { host: data.smtp_host, port: data.smtp_port, user: data.smtp_user } : null,
      source: "admin",
    };
  } catch (e) {
    console.error("[email] config", e);
    memo = null; // don't pin a transient failure for a minute
    return envConfig();
  }
}

// ---------------------------------------------------------------- delivery (REST: plain fetch, no SDKs; SMTP: nodemailer)

/** "Name <a@b.com>" -> { name, email }. */
function parseAddress(s: string): { email: string; name?: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(s);
  return m ? { email: m[2].trim(), ...(m[1].trim() ? { name: m[1].trim() } : {}) } : { email: s.trim() };
}

function build(c: EmailConfig & { provider: Exclude<EmailProvider, "smtp"> }, m: OutgoingEmail): { url: string; init: RequestInit } {
  const json = (headers: Record<string, string>, body: unknown) => ({
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const hasHeaders = Object.keys(m.headers).length > 0;

  switch (c.provider) {
    case "resend":
      return {
        url: "https://api.resend.com/emails",
        init: json(
          { Authorization: `Bearer ${c.apiKey}`, ...(m.idempotencyKey ? { "Idempotency-Key": m.idempotencyKey.slice(0, 256) } : {}) },
          {
            from: c.from, to: [m.to], subject: m.subject, html: m.html,
            ...(m.text ? { text: m.text } : {}),
            ...(c.replyTo ? { reply_to: c.replyTo } : {}),
            ...(hasHeaders ? { headers: m.headers } : {}),
            tags: [{ name: "category", value: m.category }],
          },
        ),
      };
    case "postmark":
      return {
        url: "https://api.postmarkapp.com/email",
        init: json({ "X-Postmark-Server-Token": c.apiKey }, {
          From: c.from, To: m.to, Subject: m.subject, HtmlBody: m.html,
          ...(m.text ? { TextBody: m.text } : {}),
          ...(c.replyTo ? { ReplyTo: c.replyTo } : {}),
          ...(hasHeaders ? { Headers: Object.entries(m.headers).map(([Name, Value]) => ({ Name, Value })) } : {}),
          Tag: m.category,
          // Postmark requires bulk mail on its broadcast stream (created by default on every server).
          MessageStream: m.category === "newsletter" ? "broadcast" : "outbound",
        }),
      };
    case "sendgrid":
      return {
        url: "https://api.sendgrid.com/v3/mail/send",
        init: json({ Authorization: `Bearer ${c.apiKey}` }, {
          personalizations: [{ to: [{ email: m.to }] }],
          from: parseAddress(c.from),
          ...(c.replyTo ? { reply_to: parseAddress(c.replyTo) } : {}),
          subject: m.subject,
          // SendGrid requires text/plain before text/html.
          content: [...(m.text ? [{ type: "text/plain", value: m.text }] : []), { type: "text/html", value: m.html }],
          ...(hasHeaders ? { headers: m.headers } : {}),
          categories: [m.category],
        }),
      };
    case "brevo":
      return {
        url: "https://api.brevo.com/v3/smtp/email",
        init: json({ "api-key": c.apiKey }, {
          sender: parseAddress(c.from),
          to: [{ email: m.to }],
          subject: m.subject,
          htmlContent: m.html,
          ...(m.text ? { textContent: m.text } : {}),
          ...(c.replyTo ? { replyTo: parseAddress(c.replyTo) } : {}),
          ...(hasHeaders ? { headers: m.headers } : {}),
          tags: [m.category],
        }),
      };
    case "mailgun": {
      const form = new URLSearchParams({ from: c.from, to: m.to, subject: m.subject, html: m.html, "o:tag": m.category });
      if (m.text) form.set("text", m.text);
      if (c.replyTo) form.set("h:Reply-To", c.replyTo);
      for (const [k, v] of Object.entries(m.headers)) form.set(`h:${k}`, v);
      const host = c.mailgunRegion === "eu" ? "api.eu.mailgun.net" : "api.mailgun.net";
      return {
        url: `https://${host}/v3/${encodeURIComponent(c.mailgunDomain ?? "")}/messages`,
        init: { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`api:${c.apiKey}`).toString("base64")}` }, body: form },
      };
    }
  }
}

// One transporter per SMTP account, reused across sends in this instance (no pool: serverless-safe).
let smtpCache: { key: string; send: (msg: import("nodemailer").SendMailOptions) => Promise<unknown> } | null = null;

async function smtpSend(c: EmailConfig, m: OutgoingEmail): Promise<DeliveryResult> {
  const s = c.smtp;
  if (!s) return { ok: false, status: 0, detail: "SMTP server details missing" };
  const key = `${s.host}:${s.port}:${s.user}:${c.apiKey}`;
  if (smtpCache?.key !== key) {
    const { createTransport } = await import("nodemailer"); // loaded only when SMTP is in use
    const t = createTransport({
      host: s.host,
      port: s.port,
      secure: s.port === 465, // 465: TLS from the start
      requireTLS: s.port !== 465, // 587/2525: STARTTLS is mandatory, never send credentials in clear text
      auth: { user: s.user, pass: c.apiKey },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      disableFileAccess: true, // we only ever pass strings: block file/URL reads entirely
      disableUrlAccess: true,
    });
    smtpCache = { key, send: (msg) => t.sendMail(msg) };
  }
  try {
    await smtpCache.send({
      from: c.from,
      to: m.to,
      subject: m.subject,
      html: m.html,
      ...(m.text ? { text: m.text } : {}),
      ...(c.replyTo ? { replyTo: c.replyTo } : {}),
      headers: { ...m.headers, "X-Category": m.category },
    });
    return { ok: true, status: 250 };
  } catch (e) {
    smtpCache = null; // reconnect fresh next time
    const err = e as { message?: string; responseCode?: number; code?: string };
    const detail = `${err.code ? `${err.code}: ` : ""}${err.message ?? String(e)}`.slice(0, 300);
    console.error("[email] smtp", detail);
    return { ok: false, status: err.responseCode ?? 0, detail };
  }
}

/**
 * Send with a template hosted in Resend (by alias). Subject/body come from the published template;
 * `from` and reply-to come from our settings so switching sender never needs a template edit.
 * 404 = template not synced, 422 = variables don't match: the caller falls back to local rendering.
 */
export async function deliverResendTemplate(
  c: EmailConfig,
  m: { to: string; alias: string; variables: Record<string, string>; category: string; unsubscribeUrl?: string; idempotencyKey?: string },
): Promise<DeliveryResult> {
  const headers: Record<string, string> = m.unsubscribeUrl
    ? { "List-Unsubscribe": `<${m.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
    : {};
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${c.apiKey}`,
        "Content-Type": "application/json",
        ...(m.idempotencyKey ? { "Idempotency-Key": m.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({
        from: c.from,
        to: [m.to],
        template: { id: m.alias, variables: m.variables },
        ...(c.replyTo ? { reply_to: c.replyTo } : {}),
        ...(Object.keys(headers).length ? { headers } : {}),
        tags: [{ name: "category", value: m.category }],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true, status: res.status };
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    if (res.status !== 404) console.error(`[email] resend template ${m.alias}`, res.status, detail);
    return { ok: false, status: res.status, detail };
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    console.error(`[email] resend template ${m.alias}`, detail);
    return { ok: false, status: 0, detail };
  }
}

/** Send one email. Never throws; returns the provider's status + a short error for the admin test button. */
export async function deliver(c: EmailConfig, m: OutgoingEmail): Promise<DeliveryResult> {
  if (c.provider === "smtp") return smtpSend(c, m);
  try {
    const { url, init } = build({ ...c, provider: c.provider }, m);
    const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (res.ok) return { ok: true, status: res.status };
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    console.error(`[email] ${c.provider}`, res.status, detail);
    return { ok: false, status: res.status, detail };
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    console.error(`[email] ${c.provider}`, detail);
    return { ok: false, status: 0, detail };
  }
}
