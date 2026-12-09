/** Client-safe list of supported email providers (labels + form hints). Sending lives in email-provider.ts. */
export const EMAIL_PROVIDERS = {
  resend: { label: "Resend", keyLabel: "API key", keyHint: "re_…", docs: "https://resend.com/api-keys" },
  postmark: { label: "Postmark", keyLabel: "Server API token", keyHint: "Server → API Tokens", docs: "https://account.postmarkapp.com/servers" },
  sendgrid: { label: "SendGrid", keyLabel: "API key", keyHint: "SG.…", docs: "https://app.sendgrid.com/settings/api_keys" },
  brevo: { label: "Brevo", keyLabel: "API key (v3)", keyHint: "xkeysib-…", docs: "https://app.brevo.com/settings/keys/api" },
  mailgun: { label: "Mailgun", keyLabel: "Sending API key", keyHint: "Domain → Sending keys", docs: "https://app.mailgun.com/settings/api_security" },
  smtp: { label: "SMTP (Gmail, Zoho, Outlook, any server)", keyLabel: "Password / app password", keyHint: "SMTP password", docs: "https://support.google.com/accounts/answer/185833" },
} as const;

export type EmailProvider = keyof typeof EMAIL_PROVIDERS;
export const EMAIL_PROVIDER_IDS = Object.keys(EMAIL_PROVIDERS) as [EmailProvider, ...EmailProvider[]];

/** Allowed SMTP ports: 465 = TLS from the start, 587/2525 = STARTTLS (required). 25 is blocked by most hosts. */
export const SMTP_PORTS = [465, 587, 2525] as const;

/** One-click fill for common mailboxes. "Custom" = any server (Hostinger, GoDaddy, cPanel, SES SMTP, …). */
export const SMTP_PRESETS = [
  { id: "gmail", label: "Gmail / Google Workspace", host: "smtp.gmail.com", port: 465, note: "Use a 16-character App Password (Google Account → Security → 2-Step Verification → App passwords), not your normal password. Gmail sends ~500/day (Workspace ~2,000/day); From must be this mailbox or a verified alias." },
  { id: "zoho", label: "Zoho Mail (India)", host: "smtp.zoho.in", port: 465, note: "Use smtp.zoho.com for non-India accounts. Create an app-specific password if 2FA is on." },
  { id: "outlook", label: "Outlook / Microsoft 365", host: "smtp.office365.com", port: 587, note: "SMTP AUTH must be enabled for the mailbox in Microsoft 365 admin." },
  { id: "hostinger", label: "Hostinger", host: "smtp.hostinger.com", port: 465, note: "Use the full email address as the username." },
  { id: "ses", label: "Amazon SES (SMTP)", host: "email-smtp.ap-south-1.amazonaws.com", port: 587, note: "Use SES SMTP credentials (not IAM keys). Change the region in the host if needed." },
  { id: "custom", label: "Custom server", host: "", port: 465, note: "Ask your host for the SMTP server, port and login." },
] as const;

/** Columns admins may read (never the key/password: it lives in Supabase Vault). */
export type EmailSettingsRow = {
  provider: EmailProvider;
  from_address: string;
  reply_to: string | null;
  mailgun_domain: string | null;
  mailgun_region: "us" | "eu" | null;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_user: string | null;
  key_hint: string;
  is_active: boolean;
  updated_at: string;
};
export const EMAIL_SETTINGS_COLUMNS =
  "provider, from_address, reply_to, mailgun_domain, mailgun_region, smtp_host, smtp_port, smtp_user, key_hint, is_active, updated_at";
