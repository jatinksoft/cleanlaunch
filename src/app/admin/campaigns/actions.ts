"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowRequest } from "@/lib/rate-limit";
import { planCampaign, type CampaignPlan } from "@/lib/campaign-agent";
import {
  BASE_FIELDS, CampaignSpecSchema, audienceCounts, campaignSender, checkVariables, getCampaignTemplates,
  campaignProgress, parseCsv, resolveAudience, runCampaignBatch, sendCampaignEmail, type CampaignSpec, type CampaignTemplate, type RunResult,
} from "@/lib/campaigns";

const PATH = "/admin/campaigns";
const BATCH = 20; // per call; Resend allows ~2 requests a second, so one call stays well under the time limit

async function audit(adminId: string, action: string, targetId: string, label: string, note: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("admin_actions").insert({ admin_id: adminId, action, target_type: "campaign", target_id: targetId, target_label: label.slice(0, 120), note: note.slice(0, 500) });
  if (error) console.error("[audit]", error.code, error.message);
}

const parseSpec = (raw: unknown): { spec?: CampaignSpec; error?: string } => {
  const r = CampaignSpecSchema.safeParse(raw);
  return r.success ? { spec: r.data } : { error: r.error.issues[0]?.message ?? "Check the form." };
};

async function templateFor(alias: string): Promise<CampaignTemplate | null> {
  return (await getCampaignTemplates()).find((t) => t.alias === alias) ?? null;
}

// ---------------------------------------------------------------- agent

export type AgentResult = { plan?: CampaignPlan; error?: string };

export async function askCampaignAgent(instruction: string, csv: string): Promise<AgentResult> {
  const admin = await requireAdmin(PATH);
  const text = String(instruction ?? "").trim().slice(0, 4000);
  if (text.length < 5) return { error: "Tell the agent what to send and to whom." };
  if (!allowRequest(`campaign-agent:${admin.id}`, 20, 10 * 60_000)) return { error: "Too many agent requests. Wait a few minutes." };
  try {
    const [templates, counts] = await Promise.all([getCampaignTemplates(), audienceCounts()]);
    if (templates.length === 0) return { error: "No published templates in Resend. Create and publish one there first." };
    const { columns } = parseCsv(String(csv ?? "").slice(0, 200_000));
    const res = await planCampaign(text, { templates, counts, csvColumns: columns });
    if (res.plan && !templates.some((t) => t.alias === res.plan!.templateAlias)) res.plan.templateAlias = "";
    return res;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not load templates." };
  }
}

// ---------------------------------------------------------------- preview / test

export type PreviewResult = {
  error?: string;
  count?: number;
  suppressed?: number;
  /** Left out of the waitlist invite: already on the waitlist. */
  joined?: number;
  sample?: string[];
  problems?: string[];
  fields?: string[];
};

export async function previewCampaign(raw: unknown): Promise<PreviewResult> {
  await requireAdmin(PATH);
  const { spec, error } = parseSpec(raw);
  if (!spec) return { error };
  try {
    const [template, aud] = await Promise.all([templateFor(spec.templateAlias), resolveAudience(spec)]);
    if (!template) return { error: "That template is not published in Resend." };
    const fields = [...BASE_FIELDS, ...aud.csvColumns];
    return {
      count: aud.recipients.length,
      suppressed: aud.suppressed,
      joined: aud.joined,
      sample: aud.recipients.slice(0, 5).map((r) => r.email),
      problems: checkVariables(template, spec.variables, fields, aud.recipients),
      fields,
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not build the audience." };
  }
}

/** Sends one copy to the admin, filled with the first recipient's values (or sample values). */
export async function sendCampaignTest(raw: unknown): Promise<{ ok?: string; error?: string }> {
  const admin = await requireAdmin(PATH);
  if (!admin.email) return { error: "Your account has no email address." };
  if (!allowRequest(`campaign-test:${admin.id}`, 10, 10 * 60_000)) return { error: "Too many test emails. Wait a few minutes." };
  const { spec, error } = parseSpec(raw);
  if (!spec) return { error };
  try {
    const template = await templateFor(spec.templateAlias);
    if (!template) return { error: "That template is not published in Resend." };
    const aud = await resolveAudience({ ...spec, limit: 1 });
    const fields = aud.recipients[0]?.fields ?? { EMAIL: admin.email, NAME: "Test Maker", FIRST_NAME: "Test" };
    const problems = checkVariables(template, spec.variables, [...BASE_FIELDS, ...aud.csvColumns], aud.recipients.length ? aud.recipients : undefined);
    if (problems.length) return { error: `Fix first: ${problems.join(", ")}.` };
    const res = await sendCampaignEmail(await campaignSender(), template, spec.variables, admin.email, fields);
    return res.ok ? { ok: `Test sent to ${admin.email}.` } : { error: `Resend refused it (${res.status}): ${res.detail ?? "no details"}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not send the test." };
  }
}

// ---------------------------------------------------------------- start / run / cancel

export async function startCampaign(raw: unknown, confirmCount: number, dailyLimit: number | null): Promise<{ id?: string; total?: number; error?: string }> {
  const admin = await requireAdmin(PATH);
  const perDay = dailyLimit == null ? null : Math.floor(Number(dailyLimit));
  if (perDay != null && !(perDay >= 1 && perDay <= 10000)) return { error: "Daily limit must be between 1 and 10,000." };
  const { spec, error } = parseSpec(raw);
  if (!spec) return { error };
  try {
    const template = await templateFor(spec.templateAlias);
    if (!template) return { error: "That template is not published in Resend." };
    await campaignSender(); // fail early if Resend isn't the provider
    const aud = await resolveAudience(spec);
    if (aud.recipients.length === 0) return { error: "Nobody to send to." };
    if (aud.recipients.length !== confirmCount) return { error: `The audience changed to ${aud.recipients.length}. Preview again, then confirm.` };
    const problems = checkVariables(template, spec.variables, [...BASE_FIELDS, ...aud.csvColumns], aud.recipients);
    if (problems.length) return { error: `Fix first: ${problems.join(", ")}.` };

    const db = createAdminClient();
    // The pasted CSV is not stored with the campaign: its rows are already in the recipient snapshot.
    const { data: row, error: insErr } = await db
      .from("email_campaigns")
      .insert({ name: spec.name, instruction: spec.instruction || null, template_alias: spec.templateAlias, spec: { ...spec, csv: "" }, total: aud.recipients.length, daily_limit: perDay, created_by: admin.id })
      .select("id")
      .single();
    if (insErr || !row) {
      console.error("[campaign.start]", insErr?.code, insErr?.message);
      return { error: insErr?.code === "42P01" || insErr?.code === "PGRST205" ? "Run migration 0039 first." : insErr?.code === "PGRST204" ? "Run migration 0040 first." : "Could not create the campaign." };
    }
    for (let i = 0; i < aud.recipients.length; i += 1000) {
      const chunk = aud.recipients.slice(i, i + 1000).map((r) => ({ campaign_id: row.id, email: r.email, vars: r.fields }));
      const { error: recErr } = await db.from("email_campaign_recipients").insert(chunk);
      if (recErr) {
        console.error("[campaign.recipients]", recErr.code, recErr.message);
        await db.from("email_campaigns").delete().eq("id", row.id);
        return { error: "Could not save the recipient list. Nothing was sent." };
      }
    }
    await audit(admin.id, "campaign.start", row.id, spec.name, `${aud.recipients.length} recipients; ${perDay ? `${perDay}/day automatic` : "send now"}; template ${spec.templateAlias}; sources ${spec.sources.join(", ")}`);
    revalidatePath(PATH);
    return { id: row.id, total: aud.recipients.length };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not start the campaign." };
  }
}

export type BatchResult = { error?: string; status?: string; total?: number; sent?: number; failed?: number; dailyLimit?: number | null; lastError?: string; capped?: "campaign" | "global"; stalled?: boolean };

const toBatch = (r: RunResult): BatchResult =>
  r.progress ? { ...r.progress, lastError: r.lastError, capped: r.capped, error: r.error, stalled: !!r.processed && !r.delivered && r.progress.status === "sending" } : { error: r.error ?? "Could not read progress." };

/** Sends the next small batch now. The page calls this in a loop; caps stop it, the daily cron carries on. */
export async function sendCampaignBatch(id: string): Promise<BatchResult> {
  await requireAdmin(PATH);
  if (!z.uuid().safeParse(id).success) return { error: "Unknown campaign." };
  try {
    const res = toBatch(await runCampaignBatch(id, BATCH));
    if (res.status && res.status !== "sending") revalidatePath(PATH);
    return res;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not send." };
  }
}

export async function cancelCampaign(id: string): Promise<BatchResult> {
  const admin = await requireAdmin(PATH);
  if (!z.uuid().safeParse(id).success) return { error: "Unknown campaign." };
  const db = createAdminClient();
  const { data } = await db.from("email_campaigns").update({ status: "cancelled", finished_at: new Date().toISOString() }).eq("id", id).eq("status", "sending").select("name").maybeSingle();
  if (data) {
    await db.from("email_campaign_recipients").update({ status: "skipped" }).eq("campaign_id", id).eq("status", "pending");
    await audit(admin.id, "campaign.cancel", id, data.name as string, "stopped by admin");
  }
  revalidatePath(PATH);
  const p = await campaignProgress(id);
  return p ? { ...p } : { error: "Could not read progress." };
}
