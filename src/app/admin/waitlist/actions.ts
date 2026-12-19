"use server";

import { cookies } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TAGS } from "@/lib/cache-tags";
import { PREVIEW_COOKIE, previewToken } from "@/lib/prelaunch-gate";
import { sendMail } from "@/lib/mailer";
import { unsubscribeUrl } from "@/lib/email";

export type WaitlistAdminState = { ok?: string; error?: string };

async function audit(adminId: string, action: string, note: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("admin_actions").insert({ admin_id: adminId, action, target_type: "waitlist", target_id: "waitlist", target_label: "Waitlist", note });
  if (error) console.error("[audit]", error.code, error.message);
}

/** Pre-launch switch + launch date. The date arrives as an ISO string (converted in the browser from local time). */
export async function savePrelaunch(_prev: WaitlistAdminState, formData: FormData): Promise<WaitlistAdminState> {
  const admin = await requireAdmin("/admin/waitlist");
  const prelaunch = formData.get("prelaunch") === "1";
  const raw = String(formData.get("launch_at") ?? "").trim();
  const launchAt = raw ? new Date(raw) : null;
  if (launchAt && (Number.isNaN(launchAt.getTime()) || launchAt.getFullYear() < 2024 || launchAt.getFullYear() > 2100)) return { error: "Pick a valid launch date." };

  const supabase = await createClient();
  const { error } = await supabase.from("site_settings")
    // No launch_at field (submitted before the date picker loaded): keep the saved date.
    .update({ prelaunch, ...(formData.has("launch_at") ? { launch_at: launchAt?.toISOString() ?? null } : {}), updated_at: new Date().toISOString(), updated_by: admin.id })
    .eq("id", true);
  if (error) {
    console.error("[settings.prelaunch]", error.code, error.message);
    return { error: error.code === "42703" || error.code === "PGRST204" ? "Run migration 0028 first." : "Could not save. Please retry." };
  }
  // The admin who flips it on keeps seeing the real site.
  if (prelaunch) await setPreview(true);
  await audit(admin.id, "setting.prelaunch", `${prelaunch ? "pre-launch ON" : "pre-launch off"}; launch ${launchAt?.toISOString() ?? "not set"}`);
  updateTag(TAGS.settings);
  revalidatePath("/launch");
  revalidatePath("/admin/waitlist");
  return { ok: prelaunch ? "Saved. Visitors now see the landing page (within ~20 seconds)." : "Saved. The full site is open to everyone." };
}

async function setPreview(on: boolean) {
  const jar = await cookies();
  if (!on) return jar.delete(PREVIEW_COOKIE);
  const token = await previewToken(30);
  if (token) jar.set(PREVIEW_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86_400 });
}

/** Let this browser see the full site while pre-launch is on (or stop, to check what visitors see). */
export async function togglePreview(formData: FormData) {
  await requireAdmin("/admin/waitlist");
  await setPreview(formData.get("on") === "1");
  revalidatePath("/admin/waitlist");
}

/**
 * "We're live" email to confirmed, subscribed signups not emailed yet. Each row is claimed first
 * (live_sent_at), so double clicks or two admins never send twice. 200 per click keeps the request short.
 */
export async function sendLaunchEmails(_prev: WaitlistAdminState, formData: FormData): Promise<WaitlistAdminState> {
  const admin = await requireAdmin("/admin/waitlist");
  if (formData.get("confirm") !== "yes") return { error: "Tick the box to confirm." };
  const db = createAdminClient();
  const { data: batch, error } = await db.from("waitlist").select("id").not("confirmed_at", "is", null).is("unsubscribed_at", null).is("live_sent_at", null).order("created_at").limit(200);
  if (error) return { error: "Could not read the waitlist." };
  if (!batch?.length) return { ok: "Everyone on the list has been emailed." };

  const { data: claimed, error: claimError } = await db.from("waitlist").update({ live_sent_at: new Date().toISOString() })
    .in("id", batch.map((r) => r.id)).is("live_sent_at", null).select("email");
  if (claimError) return { error: "Could not start sending. Please retry." };

  let sent = 0;
  for (let i = 0; i < (claimed ?? []).length; i += 10) {
    const chunk = claimed!.slice(i, i + 10);
    const results = await Promise.all(chunk.map((r) =>
      sendMail(r.email, "waitlist-live", { OPEN_URL: "/" }, { key: `wl-live-${r.email}`, unsubscribeUrl: unsubscribeUrl("waitlist", r.email) })));
    sent += results.filter(Boolean).length;
  }
  await audit(admin.id, "waitlist.launch_email", `${sent}/${claimed?.length ?? 0} sent`);
  revalidatePath("/admin/waitlist");
  const failed = (claimed?.length ?? 0) - sent;
  return { ok: `Sent ${sent} email${sent === 1 ? "" : "s"}${failed ? ` (${failed} failed; check the email provider)` : ""}. Click again for the next batch.` };
}
