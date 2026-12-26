"use server";

import { z } from "zod";
import { after } from "next/server";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasServerEnv } from "@/lib/server-env";
import { allowRequest, clientIp } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mailer";
import { REF_RE, confirmUrl, getWaitlistStatus, inviteUrl, launchLabel, newRefCode, statusPath } from "@/lib/waitlist";
import { getSiteSettings } from "@/lib/site-settings";
import { unsubscribeUrl } from "@/lib/email";
import { isDisposableEmail } from "@/lib/disposable-email";
import { verifyEmailAddress } from "@/lib/email-check";
import { readSource, recordSource } from "@/lib/record-source";

export type JoinState = { ok?: boolean; error?: string; invite?: string };

/**
 * Join the waitlist. Same answer for new and existing emails (no enumeration); the confirm email
 * is sent after the response, at most once per 10 minutes per address.
 */
export async function joinWaitlist(_prev: JoinState, formData: FormData): Promise<JoinState> {
  if (formData.get("company")) return { ok: true }; // honeypot
  const email = z.email().max(254).safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { error: "Enter a valid email address." };
  if (isDisposableEmail(email.data)) return { error: "Please use your real email address, not a temporary inbox." };
  const refRaw = String(formData.get("ref") ?? "");
  const ref = REF_RE.test(refRaw) ? refRaw : null;

  const h = await headers();
  const ip = clientIp(h);
  if (!allowRequest(`waitlist:${ip}`, 5, 10 * 60_000)) return { error: "Too many tries. Please wait a few minutes." };
  if (!hasServerEnv("SUPABASE_SECRET_KEY")) return { error: "The waitlist isn't open yet. Please try again later." };
  // Real mailbox? After the rate limit, so the form can't burn verification credits.
  const real = await verifyEmailAddress(email.data);
  if (!real.ok) return { error: real.error };

  // One RPC: insert-if-new with the referrer resolved in SQL (was 3 sequential round trips).
  const admin = createAdminClient();
  let row: { ref_code: string; is_new: boolean } | null = null;
  for (let attempt = 0; attempt < 3 && !row; attempt++) {
    const { data, error } = await admin
      .rpc("waitlist_join", { p_email: email.data, p_ref: ref ?? "", p_code: newRefCode() })
      .maybeSingle<{ ref_code: string; is_new: boolean }>();
    if (data) row = data;
    else if (error?.code !== "23505") { // 23505 here = rare ref_code collision: retry with a new code
      if (error) console.error("[waitlist.join]", error.code, error.message);
      return { error: "Could not save your spot right now. Please try again." };
    }
  }
  if (!row) return { error: "Could not save your spot right now. Please try again." };

  const source = row.is_new ? await readSource() : null;
  after(() => Promise.all([sendConfirm(email.data), source && recordSource({ waitlistEmail: email.data }, source)]));
  // New signup: show their invite link right away (friends count once both have confirmed).
  // Existing email: no link, so typing someone else's address never reveals theirs.
  return row.is_new ? { ok: true, invite: inviteUrl(row.ref_code) } : { ok: true };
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
