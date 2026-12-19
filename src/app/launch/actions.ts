"use server";

import { z } from "zod";
import { after } from "next/server";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasServerEnv } from "@/lib/server-env";
import { allowRequest } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mailer";
import { REF_RE, confirmUrl, getWaitlistStatus, inviteUrl, launchLabel, newRefCode, statusPath } from "@/lib/waitlist";
import { getSiteSettings } from "@/lib/site-settings";
import { unsubscribeUrl } from "@/lib/email";

export type JoinState = { ok?: boolean; error?: string };

/**
 * Join the waitlist. Same answer for new and existing emails (no enumeration); the confirm email
 * is sent after the response, at most once per 10 minutes per address.
 */
export async function joinWaitlist(_prev: JoinState, formData: FormData): Promise<JoinState> {
  if (formData.get("company")) return { ok: true }; // honeypot
  const email = z.email().max(254).safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { error: "Enter a valid email address." };
  const refRaw = String(formData.get("ref") ?? "");
  const ref = REF_RE.test(refRaw) ? refRaw : null;

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  if (!allowRequest(`waitlist:${ip}`, 5, 10 * 60_000)) return { error: "Too many tries. Please wait a few minutes." };
  if (!hasServerEnv("SUPABASE_SECRET_KEY")) return { error: "The waitlist isn't open yet. Please try again later." };

  const admin = createAdminClient();
  const { data: existing, error: readError } = await admin.from("waitlist").select("id").eq("email", email.data).maybeSingle();
  if (readError) {
    console.error("[waitlist.read]", readError.code, readError.message);
    return { error: "Could not save your spot right now. Please try again." };
  }

  if (!existing) {
    const referrer = ref ? (await admin.from("waitlist").select("id").eq("ref_code", ref).maybeSingle()).data : null;
    let inserted = false;
    for (let attempt = 0; attempt < 3 && !inserted; attempt++) {
      const { error } = await admin.from("waitlist").insert({ email: email.data, ref_code: newRefCode(), referred_by: referrer?.id ?? null });
      if (!error) inserted = true;
      else if (error.code === "23505" && error.message.includes("email")) inserted = true; // joined in a parallel request
      else if (error.code !== "23505") {
        console.error("[waitlist.insert]", error.code, error.message);
        return { error: "Could not save your spot right now. Please try again." };
      }
    }
    if (!inserted) return { error: "Could not save your spot right now. Please try again." };
  }

  after(() => sendConfirm(email.data));
  return { ok: true };
}

/**
 * Not confirmed yet → the confirm link. Already confirmed (joined again, lost the email) → the welcome
 * email again, with their seat and invite link, so "check your inbox" is always true.
 * At most one email per 10 minutes per address (claimed atomically through confirm_sent_at).
 */
async function sendConfirm(email: string) {
  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data: row } = await admin
    .from("waitlist")
    .update({ confirm_sent_at: new Date().toISOString() })
    .eq("email", email)
    .or(`confirm_sent_at.is.null,confirm_sent_at.lt.${cutoff}`)
    .select("ref_code, confirmed_at")
    .maybeSingle();
  if (!row) return; // throttled
  const key = `${email}-${cutoff.slice(0, 15)}`;
  if (!row.confirmed_at) {
    await sendMail(email, "waitlist-confirm", { CONFIRM_URL: confirmUrl(email) }, { key: `wl-confirm-${key}` });
    return;
  }
  const [status, settings] = await Promise.all([getWaitlistStatus(row.ref_code), getSiteSettings()]);
  await sendMail(email, "waitlist-welcome", {
    POSITION: status?.position ?? "",
    LAUNCH_LABEL: launchLabel(settings.launchAt),
    INVITE_URL: inviteUrl(row.ref_code),
    STATUS_URL: statusPath(row.ref_code),
  }, { key: `wl-welcome-${key}`, unsubscribeUrl: unsubscribeUrl("waitlist", email) });
}
