import "server-only";
import { env } from "@/lib/env";
import { signLink, verifyLink } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

/** Waitlist helpers (server only). The table is never exposed to the browser: everything goes through here. */

export const REF_RE = /^[a-z0-9]{8}$/;

export function newRefCode() {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789"; // no look-alikes (l, o, 0, 1)
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export const confirmUrl = (email: string) =>
  `${env.NEXT_PUBLIC_SITE_URL}/api/waitlist/confirm?${new URLSearchParams({ e: email, t: signLink("waitlist-confirm", email) })}`;

export const statusPath = (code: string) => `/launch/you?${new URLSearchParams({ c: code, t: signLink("waitlist-status", code) })}`;
export const inviteUrl = (code: string) => `${env.NEXT_PUBLIC_SITE_URL}/launch?ref=${code}`;

export const verifyConfirm = (email: string, token: string) => verifyLink("waitlist-confirm", email, token);
export const verifyStatus = (code: string, token: string) => REF_RE.test(code) && verifyLink("waitlist-status", code, token);

export type WaitlistStatus = { position: number; total: number; referrals: number; confirmed: boolean };

export async function getWaitlistStatus(code: string): Promise<WaitlistStatus | null> {
  const { data, error } = await createAdminClient().rpc("waitlist_status", { p_code: code }).maybeSingle<{ seat: number; total: number; referrals: number; confirmed: boolean }>();
  if (error || !data) {
    if (error) console.error("[waitlist.status]", error.code, error.message);
    return null;
  }
  return { position: Number(data.seat), total: Number(data.total), referrals: Number(data.referrals), confirmed: Boolean(data.confirmed) };
}

/** "Jan 15, 2027" in UTC, or a neutral phrase when no date is set yet. */
export function launchLabel(launchAt: string | null) {
  if (!launchAt) return "very soon";
  return new Date(launchAt).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
