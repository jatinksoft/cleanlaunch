import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { hasServerEnv, serverEnv } from "@/lib/server-env";
import { deliver, getEmailConfig, type OutgoingEmail } from "@/lib/email-provider";

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export type Block =
  | { p: string }
  | { code: string }
  | { button: { label: string; href: string } }
  | { small: string }
  | { list: string[] }
  /** Trusted, pre-escaped HTML built by our own code (digest rows, stats tables). Never raw user input. */
  | { html: string };

/**
 * Email categories (what users can opt out of):
 * - "transactional": account, review decisions, payments, admin messages. Always sent.
 * - "activity": comments on your products, awards, launch-day tips. Opt-out via settings or one click.
 * - "newsletter": weekly digest. Separate double opt-in list.
 */
export type EmailCategory = "transactional" | "activity" | "newsletter";

type SendOptions = {
  text?: string;
  /** Adds List-Unsubscribe + one-click (RFC 8058) headers. Required for non-transactional mail. */
  unsubscribeUrl?: string;
  /** Providers that support it (Resend) de-duplicate sends with the same key for 24h (safe retries). */
  idempotencyKey?: string;
  category?: EmailCategory;
};

/**
 * Send through the provider chosen in /admin/email (falls back to RESEND_API_KEY / EMAIL_FROM).
 * Plain REST calls, no SDKs. Never throws: email must never break a user flow.
 */
export async function sendEmail(to: string, subject: string, html: string, opts: SendOptions = {}): Promise<boolean> {
  const config = await getEmailConfig();
  if (!config) {
    console.warn("[email] no provider configured (/admin/email or RESEND_API_KEY + EMAIL_FROM); skipped:", subject);
    return false;
  }
  return (await deliver(config, toOutgoing(to, subject, html, opts))).ok;
}

export function toOutgoing(to: string, subject: string, html: string, opts: SendOptions = {}): OutgoingEmail {
  const headers: Record<string, string> = {};
  if (opts.unsubscribeUrl) {
    headers["List-Unsubscribe"] = `<${opts.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  return { to, subject, html, text: opts.text, headers, idempotencyKey: opts.idempotencyKey, category: opts.category ?? "transactional" };
}

/** Build HTML + plain text from blocks and send. The one function app code should use. */
export function sendTemplate(
  to: string,
  subject: string,
  heading: string,
  blocks: Block[],
  opts: Omit<SendOptions, "text"> = {},
): Promise<boolean> {
  return sendEmail(to, subject, emailLayout(heading, blocks, opts), { ...opts, text: emailText(heading, blocks, opts) });
}

export const abs = (h: string) => (h.startsWith("/") ? env.NEXT_PUBLIC_SITE_URL + h : h);

const stripTags = (h: string) =>
  h
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** `site`/`siteLabel` let hosted templates (Resend) use {{{SITE_URL}}} instead of baking in the domain. */
type LayoutOptions = { /** Why they get this email, when the category's usual line wouldn't be true. */ reason?: string; category?: EmailCategory; unsubscribeUrl?: string; site?: string; siteLabel?: string };

function footerText(o: { reason?: string; category?: EmailCategory; unsubscribeUrl?: string }) {
  if (o.reason) return o.reason;
  if (o.category === "newsletter") return "You're getting this because you subscribed to the Launchevo newsletter.";
  if (o.category === "activity") return "You're getting this because of activity on your Launchevo products.";
  return "You're getting this because of an action on your Launchevo account.";
}

/** Tiny, client-safe email layout. All text is escaped; links must be https or site-relative. */
/**
 * Inbox preview text: the first paragraph, cut to 140 characters. Never cut inside a {{{VARIABLE}}}
 * (templates hosted in Resend are rejected as "broken variable syntax"); drop the partial one instead.
 */
function preheader(text: string) {
  let s = text.slice(0, 140);
  if (s.lastIndexOf("{{{") > s.lastIndexOf("}}}")) s = s.slice(0, s.lastIndexOf("{{{"));
  return s.trimEnd();
}

export function emailLayout(heading: string, blocks: Block[], o: LayoutOptions = {}) {
  const site = o.site ?? env.NEXT_PUBLIC_SITE_URL;
  const siteLabel = o.siteLabel ?? site.replace(/^https?:\/\//, "");
  const firstP = blocks.find((b): b is { p: string } => "p" in b)?.p ?? "";
  const body = blocks
    .map((b) => {
      if ("p" in b) return `<p style="margin:0 0 16px;line-height:1.6">${esc(b.p).replace(/\n/g, "<br>")}</p>`;
      if ("small" in b) return `<p style="margin:0 0 12px;font-size:13px;color:#57534e;line-height:1.5">${esc(b.small).replace(/\n/g, "<br>")}</p>`;
      if ("html" in b) return b.html;
      if ("list" in b) return `<ul style="margin:0 0 16px;padding-left:20px;line-height:1.7">${b.list.map((li) => `<li>${esc(li)}</li>`).join("")}</ul>`;
      if ("code" in b)
        return `<p style="margin:0 0 16px"><span style="display:inline-block;padding:10px 16px;border:1px dashed #5b3df5;border-radius:10px;font:700 18px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em">${esc(b.code)}</span></p>`;
      return `<p style="margin:8px 0 20px"><a href="${esc(abs(b.button.href))}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#5b3df5;color:#fff;font-weight:700;text-decoration:none">${esc(b.button.label)}</a></p>`;
    })
    .join("");
  const unsub = o.unsubscribeUrl ? ` · <a href="${esc(o.unsubscribeUrl)}" style="color:#78716c">Unsubscribe</a>` : "";
  const prefs = o.category === "activity" ? ` · <a href="${esc(site)}/settings#email" style="color:#78716c">Email settings</a>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(heading || "Launchevo")}</title></head>
<body style="margin:0;background:#fafaf9;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1c1917">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader(firstP))}</div>
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px"><a href="${esc(site)}" style="display:inline-block;text-decoration:none;color:#1c1917;font-weight:900;font-size:19px;letter-spacing:-0.02em;line-height:28px"><img src="${esc(site)}/apple-icon.png" width="28" height="28" alt="" style="display:inline-block;vertical-align:middle;border:0;border-radius:7px;margin-right:8px">Launch<span style="color:#5b3df5">evo</span></a></p>
<div style="background:#fff;border:1px solid #e7e5e4;border-radius:16px;padding:28px">
${heading ? `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${esc(heading)}</h1>` : ""}${body}</div>
<p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#78716c">${esc(footerText(o))}<br><a href="${esc(site)}" style="color:#78716c">${esc(siteLabel)}</a>${prefs}${unsub}</p>
</div></body></html>`;
}

/** Plain-text alternative (better deliverability, accessible, readable in any client). */
export function emailText(heading: string, blocks: Block[], o: { category?: EmailCategory; unsubscribeUrl?: string } = {}) {
  const lines = [heading, "=".repeat(Math.min(heading.length, 60)), ""];
  for (const b of blocks) {
    if ("p" in b) lines.push(b.p, "");
    else if ("small" in b) lines.push(b.small, "");
    else if ("list" in b) lines.push(...b.list.map((li) => `- ${li}`), "");
    else if ("code" in b) lines.push(`    ${b.code}`, "");
    else if ("html" in b) lines.push(stripTags(b.html), "");
    else lines.push(`${b.button.label}: ${abs(b.button.href)}`, "");
  }
  lines.push("--", footerText(o), env.NEXT_PUBLIC_SITE_URL);
  if (o.unsubscribeUrl) lines.push(`Unsubscribe: ${o.unsubscribeUrl}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------- signed links (unsubscribe, confirm)

function linkKey() {
  // Derived from the service secret so no extra env var is needed; never exposed.
  return createHmac("sha256", serverEnv("SUPABASE_SECRET_KEY")).update("cleanlaunch-email-links-v1").digest();
}

export function signLink(purpose: string, subject: string) {
  return createHmac("sha256", linkKey()).update(`${purpose}:${subject}`).digest("base64url").slice(0, 32);
}

export function verifyLink(purpose: string, subject: string, token: string) {
  if (!hasServerEnv("SUPABASE_SECRET_KEY") || typeof token !== "string" || token.length !== 32) return false;
  const a = Buffer.from(signLink(purpose, subject));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** One-click unsubscribe URL for a user's activity emails or a newsletter address. */
export function unsubscribeUrl(kind: "activity" | "newsletter" | "waitlist" | "campaign", subject: string) {
  const q = new URLSearchParams({ k: kind, s: subject, t: signLink(`unsub-${kind}`, subject) });
  return `${env.NEXT_PUBLIC_SITE_URL}/api/email/unsubscribe?${q}`;
}
