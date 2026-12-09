import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { unsubscribeUrl } from "@/lib/email";
import { sendMail } from "@/lib/mailer";
import { TEMPLATES, type TemplateId, type TemplateVars } from "@/lib/email-templates";
import { hasServerEnv, serverEnv } from "@/lib/server-env";

export type InApp = { kind: string; title: string; body?: string | null; link?: string };
/** Which catalogued email to send (see email-templates.ts) + its variables. */
export type EmailSpec = { template: TemplateId; vars: TemplateVars; key?: string };

/**
 * One place for "tell a user something": in-app notification + (optional) email.
 * - runs with the service role, so it works from any server action
 * - the email is sent after the response (never slows or breaks the user's request)
 * - "activity" emails respect the user's opt-out and carry a one-click unsubscribe link
 */
export async function notifyUser(userId: string, inApp: InApp | null, email?: EmailSpec) {
  if (!hasServerEnv("SUPABASE_SECRET_KEY")) {
    console.warn("[notify] SUPABASE_SECRET_KEY missing; skipped", inApp?.kind ?? email?.template);
    return;
  }
  const admin = createAdminClient();
  if (inApp) {
    const { error } = await admin.from("notifications").insert({ user_id: userId, ...inApp });
    if (error) console.error("[notify]", error.code, error.message);
  }
  if (!email) return;

  after(async () => {
    const [{ data: u }, { data: prefs, error: prefErr }] = await Promise.all([
      admin.auth.admin.getUserById(userId),
      admin.from("profiles").select("email_activity, banned").eq("id", userId).maybeSingle(),
    ]);
    const to = u.user?.email;
    if (!to || (prefs as { banned?: boolean } | null)?.banned) return;
    const activity = TEMPLATES[email.template].category === "activity";
    // Opted out of activity emails? (column from migration 0013; before it, everyone is opted in)
    if (activity && !prefErr && (prefs as { email_activity?: boolean } | null)?.email_activity === false) return;
    await sendMail(to, email.template, email.vars, {
      key: email.key,
      ...(activity ? { unsubscribeUrl: unsubscribeUrl("activity", userId) } : {}),
    });
  });
}

/** Internal alert to the team inbox (ADMIN_EMAIL). Silently skipped when not configured. */
export function alertAdmin(template: TemplateId, vars: TemplateVars, key?: string) {
  if (!hasServerEnv("ADMIN_EMAIL")) return;
  after(() => sendMail(serverEnv("ADMIN_EMAIL"), template, vars, { key }).then(() => {}));
}
