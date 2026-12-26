import "server-only";
import { env } from "@/lib/env";
import { abs, emailLayout, esc, sendTemplate, type Block } from "@/lib/email";
import { deliverResendTemplate, getEmailConfig } from "@/lib/email-provider";
import { TEMPLATES, fill, needsUnsub, resendAlias, templateVars, type TemplateDef, type TemplateId, type TemplateVars } from "@/lib/email-templates";

const MAX_VALUE = 2000; // Resend's limit per string variable

// Templates Resend reported as missing (not synced yet): skip the extra API call for a while.
const missing = new Map<string, number>();
const MISSING_TTL_MS = 10 * 60_000;
export const forgetMissingTemplates = () => missing.clear();

/** Plain values (what the text means) for every variable, with the site/unsubscribe extras. */
function plainValues(id: TemplateId, vars: TemplateVars, unsubscribeUrl?: string) {
  const site = env.NEXT_PUBLIC_SITE_URL;
  const all: Record<string, string> = { SITE_URL: site, SITE_LABEL: site.replace(/^https?:\/\//, "") };
  if (unsubscribeUrl) all.UNSUB_URL = unsubscribeUrl;
  for (const [k, v] of Object.entries(vars)) {
    const s = v == null ? "" : String(v);
    all[k] = k.endsWith("_URL") ? abs(s) : s;
  }
  if (process.env.NODE_ENV !== "production") {
    const { body, subject } = templateVars(TEMPLATES[id]);
    const absent = [...body, ...subject].filter((k) => !(k in all) && !k.endsWith("_HTML"));
    if (absent.length) console.warn(`[mailer] ${id} missing vars:`, absent.join(", "));
  }
  return all;
}

/** Resend substitutes values verbatim into HTML, so encode them here. Subject copies stay plain. */
function resendValues(id: TemplateId, plain: Record<string, string>) {
  const { body, subject } = templateVars(TEMPLATES[id]);
  const out: Record<string, string> = {};
  for (const k of body) {
    const v = plain[k] ?? "";
    out[k] = (k.endsWith("_HTML") ? v : esc(v).replace(/\r?\n/g, "<br>")).slice(0, MAX_VALUE);
  }
  for (const k of subject) out[`${k}_TXT`] = (plain[k] ?? "").replace(/\s+/g, " ").slice(0, 300);
  return out;
}

/** Same template rendered locally (any provider). The layout escapes text itself, so use plain values. */
export function renderLocal(id: TemplateId, plain: Record<string, string>) {
  const def: TemplateDef = TEMPLATES[id];
  const f = (s: string) => fill(s, plain);
  const blocks = def.blocks.map((b): Block => {
    if ("p" in b) return { p: f(b.p) };
    if ("small" in b) return { small: f(b.small) };
    if ("code" in b) return { code: f(b.code) };
    if ("html" in b) return { html: f(b.html) };
    if ("list" in b) return { list: b.list.map(f) };
    return { button: { label: f(b.button.label), href: f(b.button.href) } };
  }).filter((b) => !("html" in b) || b.html.trim() !== "");
  return { subject: f(def.subject), heading: f(def.heading), blocks, category: def.category };
}

// ---------------------------------------------------------------- *_HTML building blocks (inputs escaped here)

/** Highlighted note, e.g. "Note from the reviewer: …". Empty input → "" (block disappears). */
export function htmlNote(label: string, text: string | null | undefined) {
  if (!text?.trim()) return "";
  return `<p style="margin:0 0 16px;padding:12px 14px;border-radius:10px;background:#f5f3ff;line-height:1.6"><strong>${esc(label)}</strong> ${esc(text).replace(/\r?\n/g, "<br>")}</p>`;
}

/** Two-column number table: [["Views", 120], ["Clicks", 14]]. */
export function htmlStats(rows: [string, string | number][]) {
  const tr = rows
    .map(([k, v]) => `<tr><td style="padding:8px 0;border-bottom:1px solid #f0efed;color:#57534e">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #f0efed;text-align:right;font-weight:700">${esc(String(v))}</td></tr>`)
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse;font-size:15px">${tr}</table>`;
}

/** One product card for the digest (kept well under Resend's 2,000 chars per variable). */
export function htmlProductRow(p: { rank: number; name: string; tagline: string; url: string; upvotes: number }) {
  const tagline = p.tagline.length > 140 ? `${p.tagline.slice(0, 139)}…` : p.tagline;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border:1px solid #e7e5e4;border-radius:12px"><tr><td style="padding:14px 16px"><a href="${esc(abs(p.url))}" style="color:#1c1917;font-weight:800;text-decoration:none">#${p.rank} ${esc(p.name)}</a><br><span style="color:#57534e;font-size:14px;line-height:1.5">${esc(tagline)}</span></td><td style="padding:14px 16px;text-align:right;white-space:nowrap;font-weight:700;color:#5b3df5">▲ ${p.upvotes}</td></tr></table>`;
}

export type MailOptions = { key?: string; unsubscribeUrl?: string };

/**
 * Send a catalogued email. The one function app code should use.
 * Resend → hosted template "cl-<id>" (edited in Resend). Missing template, or any other provider
 * → the same design rendered here. Never throws.
 */
export async function sendMail(to: string, id: TemplateId, vars: TemplateVars, opts: MailOptions = {}): Promise<boolean> {
  const def: TemplateDef = TEMPLATES[id];
  if (needsUnsub(def) && !opts.unsubscribeUrl) console.warn(`[mailer] ${id} sent without an unsubscribe link`);
  const plain = plainValues(id, vars, opts.unsubscribeUrl);

  const config = await getEmailConfig();
  if (!config) {
    console.warn("[mailer] no provider configured; skipped:", id);
    return false;
  }

  const alias = resendAlias(id);
  if (config.provider === "resend" && (missing.get(alias) ?? 0) < Date.now()) {
    const res = await deliverResendTemplate(config, {
      to, alias, variables: resendValues(id, plain), category: def.category,
      unsubscribeUrl: opts.unsubscribeUrl, idempotencyKey: opts.key,
    });
    if (res.ok) return true;
    if (res.status === 404) missing.set(alias, Date.now() + MISSING_TTL_MS); // not synced: use the built-in design
    else if (res.status !== 422) return false; // provider down/rejected: the fallback would fail the same way
    // 422 = template edited in Resend with variables we don't send: still deliver with the built-in design.
  }

  const r = renderLocal(id, plain);
  return sendTemplate(to, r.subject, r.heading, r.blocks, {
    category: r.category,
    unsubscribeUrl: opts.unsubscribeUrl,
    // Different payload than a rejected template attempt: never reuse its idempotency key.
    idempotencyKey: opts.key ? `${opts.key}:local` : undefined,
  });
}

// ---------------------------------------------------------------- samples (admin preview + test sends)

const SAMPLE: Record<string, string | number> = {
  NAME: "Asha", PRODUCT: "Acme Notes", WHO: "Rahul Verma", MAKER: "Asha Rao", CODE: "482913",
  NEW_EMAIL: "new@example.com", WHEN: "Mon, 14 Dec 2026 09:30 UTC", LAUNCH_DATE: "2026-12-15",
  NOTE: "Please add at least one screenshot and shorten the tagline.", REASON: "The website link doesn't load.",
  MESSAGE: "Hi! Could you update your pricing section? Thanks.", EXCERPT: "Love this! Does it work offline?",
  RANK: 1, UPVOTES: 128, WEEK: "Week 50", WEEK_DATES: "Dec 7 – Dec 13", PRICE: "₹1,999.00", PAYMENT_ID: "pay_sample123",
  AD_LABEL: "Feed ad", WEEKS: "Week 51, Week 52", SUBMITTER: "maker@example.com", CHANGES: "Name: Acme → Acme Notes",
  POSITION: 42, LAUNCH_LABEL: "Jan 15, 2027", INVITE_URL: "/launch?ref=ab12cd34", STATUS_URL: "/launch/you", OPEN_URL: "/",
  SUMMARY: "1,240 views, 86 clicks", TOP_PRODUCT: "Acme Notes", DATE: "2026-12-13", HEADLINE: "12 new users, 3 submissions",
};

export function sampleVars(id: TemplateId): TemplateVars {
  const { body, subject } = templateVars(TEMPLATES[id]);
  const out: TemplateVars = {};
  for (const k of new Set([...body, ...subject])) {
    if (k === "SITE_URL" || k === "SITE_LABEL" || k === "UNSUB_URL") continue;
    if (k.endsWith("_URL")) out[k] = "/";
    else if (k === "NOTE_HTML" || k === "ATTENTION_HTML") out[k] = htmlNote("Note from the reviewer:", "Looks great, nice work!");
    else if (k === "STATS_HTML") out[k] = htmlStats([["Views", 1240], ["Clicks", 86], ["Upvotes", 32]]);
    else if (/^P\d+_HTML$/.test(k)) out[k] = Number(k.slice(1, -5)) <= 3 ? htmlProductRow({ rank: Number(k.slice(1, -5)), name: `Sample product ${k.slice(1, -5)}`, tagline: "A short, clear tagline that says what it does.", url: "/", upvotes: 100 - Number(k.slice(1, -5)) * 10 }) : "";
    else out[k] = SAMPLE[k] ?? k.toLowerCase();
  }
  return out;
}

/** Full HTML of a template with sample data, rendered locally (what non-Resend providers send). */
export function previewHtml(id: TemplateId) {
  const r = renderLocal(id, plainValues(id, sampleVars(id), TEMPLATES[id].category === "transactional" ? undefined : "#unsubscribe"));
  return { subject: r.subject, html: emailLayout(r.heading, r.blocks, { category: r.category, reason: (TEMPLATES[id] as TemplateDef).reason, unsubscribeUrl: r.category === "transactional" ? undefined : "#unsubscribe" }) };
}
