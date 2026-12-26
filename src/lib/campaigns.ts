import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { esc, unsubscribeUrl } from "@/lib/email";
import { deliverResendTemplate, getEmailConfig, type EmailConfig } from "@/lib/email-provider";
import { listRemoteTemplates, resendManagementKey } from "@/lib/resend-templates";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Email campaigns: an admin picks who (waitlist / newsletter / users / a pasted CSV), a template that
 * lives in Resend, and what goes in each {{{VARIABLE}}}. Recipients are snapshotted when the campaign
 * starts and sent in small batches, so a long list survives closed tabs and timeouts and nobody gets
 * the same email twice. Every email carries a one-click unsubscribe; unsubscribed addresses are
 * suppressed for all future campaigns.
 */

export const SOURCES = ["waitlist", "newsletter", "users", "csv"] as const;
export type Source = (typeof SOURCES)[number];
export const SOURCE_LABEL: Record<Source, string> = {
  waitlist: "Waitlist (confirmed)",
  newsletter: "Newsletter subscribers",
  users: "Registered users",
  csv: "Pasted CSV list",
};

/** Per-recipient fields a variable can take its value from. CSV adds its own columns (upper-cased). */
export const BASE_FIELDS = ["EMAIL", "NAME", "FIRST_NAME"] as const;
/** Filled by us on every send; never asked for. */
export const AUTO_VARS = ["UNSUB_URL", "SITE_URL", "SITE_LABEL"] as const;

const MAX_VALUE = 2000; // Resend's limit per string variable
const MAX_RECIPIENTS = 50_000;
const MAX_CSV_ROWS = 20_000;

export const VarSpecSchema = z.object({
  key: z.string().regex(/^[A-Z0-9_]{1,60}$/),
  kind: z.enum(["static", "field"]),
  value: z.string().max(MAX_VALUE),
});
export const CampaignSpecSchema = z.object({
  name: z.string().trim().min(1, "Give the campaign a name.").max(120),
  sources: z.array(z.enum(SOURCES)).min(1, "Pick at least one audience."),
  csv: z.string().max(2_000_000).default(""),
  limit: z.number().int().min(1).max(MAX_RECIPIENTS).nullable().default(null),
  templateAlias: z.string().trim().min(1, "Pick a template.").max(200),
  variables: z.array(VarSpecSchema).max(60).default([]),
  instruction: z.string().max(4000).default(""),
});
export type CampaignSpec = z.infer<typeof CampaignSpecSchema>;
export type VarSpec = z.infer<typeof VarSpecSchema>;

export type Recipient = { email: string; fields: Record<string, string> };

// ---------------------------------------------------------------- templates (live in Resend)

export type CampaignTemplate = { alias: string; name: string; subject: string; variables: { key: string; required: boolean }[] };

let templateMemo: { at: number; value: CampaignTemplate[] } | null = null;

/** Published Resend templates with their variables. Kept in memory for a minute (one call per template). */
export async function getCampaignTemplates(fresh = false): Promise<CampaignTemplate[]> {
  if (!fresh && templateMemo && Date.now() - templateMemo.at < 60_000) return templateMemo.value;
  const key = await resendManagementKey();
  if (!key) throw new Error("No Resend API key. Set it in /admin/email.");
  // Our system emails (cl-…: password reset, receipts, waitlist…) need app data such as a position or an
  // order id, so they never belong in a campaign. Offer our campaign templates and any template made in Resend.
  const remote = [...(await listRemoteTemplates(key)).values()].filter(
    (t) => t.status === "published" && (!t.alias?.startsWith("cl-") || t.alias.startsWith("cl-campaign-")),
  );
  const value = (
    await Promise.all(
      remote.map(async (t) => {
        const res = await fetch(`https://api.resend.com/templates/${encodeURIComponent(t.id)}`, {
          headers: { Authorization: `Bearer ${key}` },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        }).catch(() => null);
        if (!res?.ok) return null;
        const j = (await res.json().catch(() => ({}))) as { name?: string; subject?: string; variables?: { key?: string; fallback_value?: unknown }[] };
        return {
          alias: t.alias ?? t.id,
          name: j.name ?? t.alias ?? t.id,
          subject: j.subject ?? "",
          variables: (j.variables ?? [])
            .filter((v): v is { key: string; fallback_value?: unknown } => typeof v.key === "string")
            .map((v) => ({ key: v.key, required: v.fallback_value === undefined || v.fallback_value === null })),
        };
      }),
    )
  ).filter((t): t is CampaignTemplate => t !== null).sort((a, b) => a.name.localeCompare(b.name));
  templateMemo = { at: Date.now(), value };
  return value;
}

// ---------------------------------------------------------------- audience

const EMAIL_RE = /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$/;
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/** CSV with a header row; one column must be "email". Other columns become fields (NAME, COMPANY…). */
export function parseCsv(text: string): { rows: Recipient[]; columns: string[]; error?: string } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return { rows: [], columns: [] };
  const split = (line: string) => {
    const out: string[] = [];
    let cur = "", quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") { out.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  // No header (just addresses, one per line or comma separated): take every email found, no extra fields.
  if (lines[0].includes("@")) {
    const seen = new Set<string>();
    for (const line of lines) for (const cell of line.split(/[,;\s]+/)) {
      const email = cell.trim().replace(/^"|"$/g, "").toLowerCase();
      if (EMAIL_RE.test(email) && email.length <= 254) seen.add(email);
    }
    if (seen.size > MAX_CSV_ROWS) return { rows: [], columns: [], error: `The list is limited to ${MAX_CSV_ROWS.toLocaleString("en-IN")} addresses.` };
    return { rows: [...seen].map((email) => ({ email, fields: {} })), columns: [] };
  }
  const header = split(lines[0]).map((h) => h.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const emailCol = header.indexOf("EMAIL");
  if (emailCol < 0) return { rows: [], columns: [], error: 'Paste one email per line, or a CSV whose first line has an "email" column.' };
  if (lines.length - 1 > MAX_CSV_ROWS) return { rows: [], columns: [], error: `CSV is limited to ${MAX_CSV_ROWS.toLocaleString("en-IN")} rows.` };
  const rows: Recipient[] = [];
  for (const line of lines.slice(1)) {
    const cells = split(line);
    const email = (cells[emailCol] ?? "").toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 254) continue;
    const fields: Record<string, string> = {};
    header.forEach((h, i) => { if (h && i !== emailCol) fields[h] = (cells[i] ?? "").slice(0, MAX_VALUE); });
    rows.push({ email, fields });
  }
  return { rows, columns: header.filter((h, i) => h && i !== emailCol) };
}

async function loadSource(source: Exclude<Source, "csv">): Promise<Recipient[]> {
  const admin = createAdminClient();
  const out: Recipient[] = [];
  if (source === "users") {
    // Emails live in auth.users; names and the activity-email switch in profiles.
    const names = new Map<string, { name: string; ok: boolean }>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin.from("profiles").select("id, full_name, email_activity").range(from, from + 999);
      if (error) throw new Error(`profiles: ${error.message}`);
      for (const p of data ?? []) names.set(p.id as string, { name: (p.full_name as string | null) ?? "", ok: p.email_activity !== false });
      if (!data || data.length < 1000) break;
    }
    for (let page = 1; page <= 100; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error(`users: ${error.message}`);
      for (const u of data.users) {
        const p = names.get(u.id);
        if (!u.email || !u.email_confirmed_at || p?.ok === false) continue;
        const name = p?.name ?? "";
        out.push({ email: u.email.toLowerCase(), fields: { NAME: name, FIRST_NAME: firstName(name) } });
      }
      if (data.users.length < 1000) break;
    }
    return out;
  }
  const table = source === "waitlist" ? "waitlist" : "newsletter_subscribers";
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from(table).select("email").not("confirmed_at", "is", null).is("unsubscribed_at", null).order("email").range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    for (const r of data ?? []) out.push({ email: String(r.email).toLowerCase(), fields: {} });
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** The one template that must not reach people who already joined (or left) the waitlist. */
const WAITLIST_INVITE = "cl-campaign-waitlist-invite";

/** Joined and confirmed, or joined and unsubscribed. Someone who never confirmed may be invited again. */
async function waitlistMembers(): Promise<Set<string>> {
  const admin = createAdminClient();
  const out = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("waitlist").select("email").or("confirmed_at.not.is.null,unsubscribed_at.not.is.null").order("email").range(from, from + 999);
    if (error) throw new Error(`waitlist: ${error.message}`);
    for (const r of data ?? []) out.add(String(r.email).toLowerCase());
    if (!data || data.length < 1000) return out;
  }
}

/** Everyone the spec reaches: merged (first source wins for fields), de-duplicated, suppressions removed. */
export async function resolveAudience(spec: Pick<CampaignSpec, "sources" | "csv" | "limit" | "templateAlias">) {
  const [members, ...lists] = await Promise.all([
    spec.templateAlias === WAITLIST_INVITE ? waitlistMembers() : new Set<string>(),
    ...spec.sources.filter((s): s is Exclude<Source, "csv"> => s !== "csv").map(loadSource),
  ]);
  const csv = spec.sources.includes("csv") ? parseCsv(spec.csv) : { rows: [], columns: [] as string[] };
  if ("error" in csv && csv.error) throw new Error(csv.error);

  const admin = createAdminClient();
  const suppressed = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("email_suppressions").select("email").range(from, from + 999);
    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205") throw new Error("Run migration 0039 first.");
      throw new Error(`suppressions: ${error.message}`);
    }
    for (const r of data ?? []) suppressed.add(r.email as string);
    if (!data || data.length < 1000) break;
  }

  const byEmail = new Map<string, Recipient>();
  let skipped = 0;
  const joined = new Set<string>();
  for (const r of [...lists.flat(), ...csv.rows]) {
    if (suppressed.has(r.email)) { skipped++; continue; }
    if (members.has(r.email)) { joined.add(r.email); continue; }
    const prev = byEmail.get(r.email);
    if (prev) { for (const [k, v] of Object.entries(r.fields)) if (!prev.fields[k] && v) prev.fields[k] = v; continue; }
    byEmail.set(r.email, { email: r.email, fields: { ...r.fields } });
  }
  let recipients = [...byEmail.values()];
  if (recipients.length > MAX_RECIPIENTS) recipients = recipients.slice(0, MAX_RECIPIENTS);
  if (spec.limit) recipients = recipients.slice(0, spec.limit);
  for (const r of recipients) {
    r.fields.EMAIL = r.email;
    r.fields.NAME ??= "";
    if (!r.fields.FIRST_NAME) r.fields.FIRST_NAME = firstName(r.fields.NAME ?? "");
  }
  return { recipients, suppressed: skipped, joined: joined.size, csvColumns: csv.columns };
}

/** How many each source reaches right now (for the agent and the form). */
export async function audienceCounts() {
  const admin = createAdminClient();
  const count = async (table: string) => {
    const { count: n } = await admin.from(table).select("email", { count: "exact", head: true }).not("confirmed_at", "is", null).is("unsubscribed_at", null);
    return n ?? 0;
  };
  const [waitlist, newsletter, users] = await Promise.all([
    count("waitlist"),
    count("newsletter_subscribers"),
    admin.from("profiles").select("id", { count: "exact", head: true }).then((r) => r.count ?? 0),
  ]);
  return { waitlist, newsletter, users };
}

// ---------------------------------------------------------------- variables

/** Problems that would make Resend reject the send (required variable with no value). */
/**
 * Problems that would make Resend reject the send or the email look broken. With recipients, a
 * per-person field that is empty for someone counts too (an empty subject is refused by Resend).
 */
export function checkVariables(template: CampaignTemplate, vars: VarSpec[], fields: string[], recipients?: Recipient[]) {
  const set = new Map(vars.map((v) => [v.key, v]));
  const subjectKeys = new Set(template.variables.map((v) => v.key).filter((k) => k.endsWith("_TXT")));
  const problems: string[] = [];
  for (const v of template.variables) {
    if ((AUTO_VARS as readonly string[]).includes(v.key)) continue;
    const spec = set.get(v.key) ?? (v.key.endsWith("_TXT") ? set.get(v.key.slice(0, -4)) : undefined);
    const mustFill = v.required || subjectKeys.has(v.key);
    if (!spec || (spec.kind === "static" && spec.value.trim() === "")) {
      if (mustFill) problems.push(`${v.key} has no value`);
      continue;
    }
    if (spec.kind === "field") {
      if (!fields.includes(spec.value)) { problems.push(`${v.key} uses unknown field ${spec.value}`); continue; }
      if (v.key.endsWith("_URL")) { problems.push(`${v.key} must be a link typed in (Same for everyone)`); continue; }
      const empty = mustFill && recipients ? recipients.filter((r) => !(r.fields[spec.value] ?? "").trim()).length : 0;
      if (empty) problems.push(`${v.key} uses ${spec.value}, which is empty for ${empty} ${empty === 1 ? "person" : "people"}: type a text instead`);
      continue;
    }
    if (v.key.endsWith("_URL") && !/^https:\/\/[^\s"<>]+$/.test(spec.value.trim())) problems.push(`${v.key} must be a full https:// link`);
  }
  return problems;
}

/**
 * The public address campaign links and pictures point at. On a dev machine NEXT_PUBLIC_SITE_URL is
 * http://localhost, which no recipient can open, so emails always use the live https site.
 * CAMPAIGN_SITE_URL overrides it (e.g. a staging domain).
 */
export function campaignSiteUrl() {
  const own = (process.env.CAMPAIGN_SITE_URL || env.NEXT_PUBLIC_SITE_URL).replace(/\/+$/, "");
  return /^https:\/\//.test(own) && !/localhost|127\.0\.0\.1/.test(own) ? own : "https://www.launchevo.com";
}

/** Values for one recipient, encoded the way Resend substitutes them (verbatim into HTML). */
export function recipientVariables(template: CampaignTemplate, vars: VarSpec[], fields: Record<string, string>, unsubUrl: string) {
  const site = campaignSiteUrl();
  const plain: Record<string, string> = { SITE_URL: site, SITE_LABEL: site.replace(/^https?:\/\//, ""), UNSUB_URL: unsubUrl };
  for (const v of vars) plain[v.key] = v.kind === "field" ? (fields[v.value] ?? "") : v.value;
  const out: Record<string, string> = {};
  for (const { key } of template.variables) {
    if ((AUTO_VARS as readonly string[]).includes(key)) { out[key] = plain[key]; continue; }
    const base = key.endsWith("_TXT") && !(key in plain) ? key.slice(0, -4) : key;
    const value = plain[base] ?? "";
    if (key.endsWith("_TXT")) out[key] = value.replace(/\s+/g, " ").slice(0, 300); // subject: plain text
    else if (key.endsWith("_HTML")) {
      // Raw HTML only from the admin's own static text; a recipient's field (name, CSV cell) is always escaped.
      const spec = vars.find((v) => v.key === base);
      out[key] = (spec?.kind === "static" ? value : esc(value)).slice(0, MAX_VALUE);
    } else out[key] = esc(value).replace(/\r?\n/g, "<br>").slice(0, MAX_VALUE);
  }
  return out;
}

// ---------------------------------------------------------------- sending

/** Campaigns send from the same address as every other email (/admin/email). CAMPAIGN_FROM can override it. */
export async function campaignSender(): Promise<EmailConfig> {
  const c = await getEmailConfig();
  if (!c || c.provider !== "resend") throw new Error("Campaigns send through Resend templates: choose Resend in /admin/email.");
  const from = process.env.CAMPAIGN_FROM?.trim();
  return { ...c, from: from || c.from };
}

export async function sendCampaignEmail(
  sender: EmailConfig,
  template: CampaignTemplate,
  vars: VarSpec[],
  to: string,
  fields: Record<string, string>,
  idempotencyKey?: string,
) {
  // Same signed link, on the live site (never localhost when sent from a dev machine).
  const unsub = campaignSiteUrl() + unsubscribeUrl("campaign", to).slice(env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "").length);
  return deliverResendTemplate(sender, {
    to,
    alias: template.alias,
    variables: recipientVariables(template, vars, fields, unsub),
    category: "newsletter",
    unsubscribeUrl: unsub,
    idempotencyKey,
  });
}

// ---------------------------------------------------------------- running (shared by the page and the daily cron)

/** Most emails all campaigns may send in one UTC day (Resend free plan: 100). CAMPAIGN_DAILY_CAP overrides. */
export function globalDailyCap() {
  const n = Number(process.env.CAMPAIGN_DAILY_CAP);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 100;
}

export type CampaignProgress = { status: string; total: number; sent: number; failed: number; dailyLimit: number | null };
export type RunResult = { error?: string; progress?: CampaignProgress; lastError?: string; capped?: "campaign" | "global"; processed?: number; delivered?: number };

async function sentToday(campaignId: string | null) {
  const { data, error } = await createAdminClient().rpc("campaign_sent_today", { p_campaign: campaignId });
  if (error) throw new Error(error.code === "PGRST202" ? "Run migration 0040 first." : `sent today: ${error.message}`);
  return Number(data) || 0;
}

export async function campaignProgress(id: string): Promise<CampaignProgress | null> {
  const { data, error } = await createAdminClient().rpc("refresh_campaign", { p_campaign: id }).maybeSingle<{ status: string; total: number; sent: number; failed: number; daily_limit: number | null }>();
  if (error || !data) return null;
  return { status: data.status, total: data.total, sent: data.sent, failed: data.failed, dailyLimit: data.daily_limit ?? null };
}

/**
 * Send up to `max` emails of one campaign, respecting its own daily limit and the global daily cap.
 * Recipients are claimed first (claim_campaign_batch), so two runners never send the same email.
 */
export async function runCampaignBatch(id: string, max = 20): Promise<RunResult> {
  const db = createAdminClient();
  const { data: c } = await db.from("email_campaigns").select("id, status, template_alias, spec, daily_limit").eq("id", id).maybeSingle();
  if (!c) return { error: "Unknown campaign." };
  if (c.status !== "sending") return { progress: (await campaignProgress(id)) ?? undefined };

  const [globalLeft, ownLeft] = await Promise.all([
    sentToday(null).then((n) => globalDailyCap() - n),
    c.daily_limit ? sentToday(id).then((n) => (c.daily_limit as number) - n) : Promise.resolve(Infinity),
  ]);
  const room = Math.min(max, globalLeft, ownLeft);
  if (room <= 0) return { progress: (await campaignProgress(id)) ?? undefined, capped: ownLeft <= 0 ? "campaign" : "global" };

  const spec = CampaignSpecSchema.safeParse(c.spec);
  const template = (await getCampaignTemplates().catch(() => [])).find((t) => t.alias === c.template_alias);
  if (!spec.success || !template) return { error: "The template is no longer published in Resend. Publish it again, then resume." };
  const sender = await campaignSender();

  const { data: batch, error } = await db.rpc("claim_campaign_batch", { p_campaign: id, p_limit: room });
  if (error) {
    console.error("[campaign.claim]", error.code, error.message);
    return { error: "Could not read the next batch." };
  }
  let lastError: string | undefined;
  let delivered = 0;
  for (const [i, r] of ((batch ?? []) as { email: string; vars: Record<string, string> }[]).entries()) {
    if (i > 0) await new Promise((res) => setTimeout(res, 520)); // Resend: ~2 requests a second
    const res = await sendCampaignEmail(sender, template, spec.data.variables, r.email, r.vars ?? {}, `campaign-${id}-${r.email}`);
    if (!res.ok && (res.status === 429 || res.status === 0 || res.status >= 500)) {
      // Temporary (rate limit, provider down, or Resend's own daily quota): put it back for the next run.
      await db.from("email_campaign_recipients").update({ status: "pending", claimed_at: null }).eq("campaign_id", id).eq("email", r.email);
      lastError = res.status === 429 ? "Resend limit reached: the rest goes in the next run." : `Resend ${res.status}: ${res.detail ?? ""}`.slice(0, 200);
      if (res.status === 429) break;
      continue;
    }
    if (res.ok) delivered++;
    else lastError = `${r.email}: ${res.detail ?? res.status}`.slice(0, 200);
    await db
      .from("email_campaign_recipients")
      .update(res.ok ? { status: "sent", sent_at: new Date().toISOString(), error: null } : { status: "failed", error: (res.detail ?? `HTTP ${res.status}`).slice(0, 300) })
      .eq("campaign_id", id)
      .eq("email", r.email);
  }
  await db.from("email_campaigns").update({ last_run_at: new Date().toISOString() }).eq("id", id);
  return { progress: (await campaignProgress(id)) ?? undefined, lastError, processed: (batch ?? []).length, delivered };
}

/** Daily cron: every unfinished campaign gets its share of today's quota, oldest first, until time runs out. */
export async function runDueCampaigns(deadline: number) {
  const { data, error } = await createAdminClient().from("email_campaigns").select("id").eq("status", "sending").order("created_at");
  if (error) return { error: error.message, ran: 0 };
  let ran = 0;
  for (const { id } of data ?? []) {
    while (Date.now() < deadline - 20_000) {
      const res = await runCampaignBatch(id as string, 20);
      // Stop on errors, caps, Resend limits, or nothing claimable (another runner holds the rest).
      // A batch where nothing went out (Resend down, every address put back) waits for the next run instead of retrying in a loop.
      if (res.error || res.capped || !res.processed || !res.delivered || res.lastError?.startsWith("Resend limit")) break;
      ran++;
      if (!res.progress || res.progress.status !== "sending") break;
    }
    if (Date.now() >= deadline - 20_000) break;
  }
  return { ran };
}
