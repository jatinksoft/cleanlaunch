"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { EMAIL_PROVIDER_IDS, EMAIL_PROVIDERS, EMAIL_SETTINGS_COLUMNS, SMTP_PORTS, type EmailSettingsRow } from "@/lib/email-providers";
import { clearEmailConfigCache, deliver, getEmailConfig } from "@/lib/email-provider";
import { emailLayout, emailText, toOutgoing, unsubscribeUrl } from "@/lib/email";
import { TEMPLATES, TEMPLATE_IDS, type TemplateId } from "@/lib/email-templates";
import { forgetMissingTemplates, sampleVars, sendMail } from "@/lib/mailer";
import { resendManagementKey, resetTemplate, syncMissingTemplates } from "@/lib/resend-templates";

const EMAIL = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/;
const address = (label: string) =>
  z.string().trim().max(200, `${label}: too long`).refine(
    (v) => EMAIL.test(v) || /^[^<>]*<\s*[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+\s*>$/.test(v),
    `${label}: use name@domain.com or Name <name@domain.com>`,
  );

const schema = z
  .object({
    provider: z.enum(EMAIL_PROVIDER_IDS),
    from_address: address("From"),
    reply_to: z.union([z.literal(""), address("Reply-to")]).default(""),
    api_key: z.string().trim().max(512).default(""),
    mailgun_domain: z.string().trim().toLowerCase().max(253).default(""),
    mailgun_region: z.enum(["us", "eu"]).default("us"),
    smtp_host: z.string().trim().toLowerCase().max(253).default(""),
    smtp_port: z.coerce.number().int().default(465),
    smtp_user: z.string().trim().max(200).default(""),
    active: z.literal("on").optional(),
    updated_at: z.string().default(""),
  })
  .refine((v) => v.provider !== "mailgun" || /^[a-z0-9.-]{3,253}$/.test(v.mailgun_domain), {
    message: "Mailgun needs your sending domain (e.g. mg.yourdomain.com)",
  })
  .refine((v) => v.provider !== "smtp" || /^[a-z0-9.-]{3,253}$/.test(v.smtp_host), { message: "SMTP server looks wrong (e.g. smtp.gmail.com)" })
  .refine((v) => v.provider !== "smtp" || (SMTP_PORTS as readonly number[]).includes(v.smtp_port), { message: `SMTP port must be ${SMTP_PORTS.join(", ")}` })
  .refine((v) => v.provider !== "smtp" || v.smtp_user.length > 0, { message: "SMTP username is required (usually the full email address)" });

export type EmailSettingsState = { ok?: string; error?: string };

export async function saveEmailSettings(_prev: EmailSettingsState, formData: FormData): Promise<EmailSettingsState> {
  const admin = await requireAdmin("/admin/email");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const v = parsed.data;

  const supabase = await createClient();
  const { data: before } = await supabase.from("email_settings").select(EMAIL_SETTINGS_COLUMNS).maybeSingle<EmailSettingsRow>();

  // security definer RPC: checks is_admin(), writes the key to Vault, optimistic lock on updated_at.
  const { error } = await supabase.rpc("save_email_settings", {
    p_provider: v.provider,
    p_from: v.from_address,
    p_reply_to: v.reply_to,
    p_domain: v.mailgun_domain,
    p_region: v.mailgun_region,
    p_smtp_host: v.smtp_host,
    p_smtp_port: v.smtp_port,
    p_smtp_user: v.smtp_user,
    p_active: v.active === "on",
    p_api_key: v.api_key || null,
    p_expected: v.updated_at || null,
  });
  if (error) {
    console.error("[email.settings]", error.code, error.message);
    const msg: Record<string, string> = {
      PGRST202: "Run migrations 0017 and 0018 first to manage email here.",
      "40001": "Someone else changed these settings meanwhile. Reload the page and try again.",
      "22023": error.message.includes("required") ? v.provider === "smtp" ? "Enter the SMTP password (needed when the provider, server or username changes)." : `Paste the ${EMAIL_PROVIDERS[v.provider].label} API key (needed when switching provider).` : "That API key doesn't look right.",
      "23514": "A value is not valid. Check the addresses and domain.",
    };
    return { error: msg[error.code] ?? "Could not save. Please retry." };
  }

  const changes = [
    before?.provider !== v.provider && `provider ${before ? EMAIL_PROVIDERS[before.provider].label : "env"} → ${EMAIL_PROVIDERS[v.provider].label}`,
    v.provider === "smtp" && (before?.smtp_host !== v.smtp_host || before?.smtp_user !== v.smtp_user) && `smtp ${v.smtp_user}@${v.smtp_host}:${v.smtp_port}`,
    v.api_key && (v.provider === "smtp" ? "new password" : "new API key"),
    before?.from_address !== v.from_address && `from ${v.from_address}`,
    before && before.is_active !== (v.active === "on") && (v.active === "on" ? "enabled" : "paused (using env fallback)"),
  ].filter(Boolean);
  const { error: auditErr } = await supabase.from("admin_actions").insert({
    admin_id: admin.id, action: "email.update", target_type: "setting", target_id: "email",
    target_label: "email provider", note: changes.join("; ") || "no changes",
  });
  if (auditErr) console.error("[audit]", auditErr.code, auditErr.message);

  clearEmailConfigCache(); // this instance; others pick it up within a minute
  revalidatePath("/admin/email");
  return { ok: "Saved. New emails use these settings within a minute." };
}

/** Send a real email to the signed-in admin with the live settings, and show the provider's answer. */
export async function sendTestEmail(): Promise<EmailSettingsState> {
  const admin = await requireAdmin("/admin/email");
  if (!admin.email) return { error: "Your account has no email address." };

  clearEmailConfigCache();
  const config = await getEmailConfig();
  if (!config) return { error: "No provider configured yet. Save settings above first." };

  const label = EMAIL_PROVIDERS[config.provider].label;
  const blocks = [
    { p: `This is a test from CleanLaunch, sent through ${label}${config.source === "env" ? " (environment fallback)" : ""}.` },
    { p: "If you can read this, email delivery works." },
    { button: { label: "Open admin", href: "/admin/email" } },
  ];
  const subject = `Test email via ${label}`;
  const res = await deliver(config, toOutgoing(admin.email, subject, emailLayout(subject, blocks), { text: emailText(subject, blocks) }));
  if (res.ok) return { ok: `Sent to ${admin.email} via ${label}. Check your inbox (and spam).` };
  return { error: `${label} rejected it (${res.status || "network"}): ${res.detail || "no details"}` };
}

// ---------------------------------------------------------------- hosted templates (Resend)

/** Create + publish every template missing in Resend. Never touches templates that already exist. */
export async function syncTemplatesAction(): Promise<EmailSettingsState> {
  const admin = await requireAdmin("/admin/email");
  const key = await resendManagementKey();
  if (!key) return { error: "Add a Resend API key first (provider settings above, or RESEND_API_KEY)." };
  try {
    const r = await syncMissingTemplates(key);
    forgetMissingTemplates();
    const supabase = await createClient();
    await supabase.from("admin_actions").insert({
      admin_id: admin.id, action: "email.templates_sync", target_type: "setting", target_id: "email",
      target_label: "email templates", note: `created ${r.created.length}, failed ${r.failed.length}`,
    });
    revalidatePath("/admin/email");
    if (r.failed.length) return { error: `Created ${r.created.length}; ${r.failed.length} failed (${r.failed.slice(0, 3).join(", ")}…). Run sync again.` };
    return { ok: r.created.length ? `Created and published ${r.created.length} templates in Resend.` : "All templates already exist in Resend. Nothing changed." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not reach Resend." };
  }
}

const templateId = z.enum(TEMPLATE_IDS as [TemplateId, ...TemplateId[]]);

/** Overwrite one template in Resend with the built-in default (undo a broken edit). */
export async function resetTemplateAction(_prev: EmailSettingsState, formData: FormData): Promise<EmailSettingsState> {
  const admin = await requireAdmin("/admin/email");
  const id = templateId.safeParse(formData.get("id"));
  if (!id.success) return { error: "Unknown template" };
  const key = await resendManagementKey();
  if (!key) return { error: "Add a Resend API key first." };
  try {
    await resetTemplate(key, id.data);
    forgetMissingTemplates();
    const supabase = await createClient();
    await supabase.from("admin_actions").insert({
      admin_id: admin.id, action: "email.template_reset", target_type: "setting", target_id: id.data, target_label: `template ${id.data}`,
    });
    revalidatePath("/admin/email");
    return { ok: "Reset to default and published." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not reach Resend." };
  }
}

/** Send one template with sample data to the signed-in admin (through the live provider + hosted template). */
export async function testTemplateAction(_prev: EmailSettingsState, formData: FormData): Promise<EmailSettingsState> {
  const admin = await requireAdmin("/admin/email");
  const id = templateId.safeParse(formData.get("id"));
  if (!id.success) return { error: "Unknown template" };
  if (!admin.email) return { error: "Your account has no email address." };
  clearEmailConfigCache();
  forgetMissingTemplates();
  const unsub = TEMPLATES[id.data].category === "transactional" ? undefined : unsubscribeUrl("activity", admin.id);
  const ok = await sendMail(admin.email, id.data, sampleVars(id.data), { unsubscribeUrl: unsub });
  return ok ? { ok: `Sent to ${admin.email}` } : { error: "Send failed. Check the provider settings and server logs." };
}
