import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMail } from "@/lib/mailer";
import { getSiteSettings } from "@/lib/site-settings";
import { getWaitlistStatus, inviteUrl, launchLabel, statusPath, verifyConfirm } from "@/lib/waitlist";
import { unsubscribeUrl } from "@/lib/email";

/** Waitlist double opt-in: /api/waitlist/confirm?e=<email>&t=<signature> → the personal status page. */
export async function GET(request: NextRequest) {
  const e = request.nextUrl.searchParams.get("e") ?? "";
  const t = request.nextUrl.searchParams.get("t") ?? "";
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), { headers: { "X-Robots-Tag": "noindex" } });
  if (!verifyConfirm(e, t)) return go("/launch?joined=invalid");

  const admin = createAdminClient();
  const now = new Date().toISOString();
  // Only the first click flips it (and sends the welcome email); later clicks just show the status.
  const { data: fresh, error } = await admin.from("waitlist").update({ confirmed_at: now, unsubscribed_at: null }).eq("email", e).is("confirmed_at", null).select("ref_code").maybeSingle();
  if (error) {
    console.error("[waitlist.confirm]", error.code, error.message);
    return go("/launch?joined=error");
  }
  const code = fresh?.ref_code ?? (await admin.from("waitlist").select("ref_code").eq("email", e).maybeSingle()).data?.ref_code;
  if (!code) return go("/launch?joined=invalid");

  if (fresh) {
    const [status, settings] = await Promise.all([getWaitlistStatus(code), getSiteSettings()]);
    await sendMail(e, "waitlist-welcome", {
      POSITION: status?.position ?? "",
      LAUNCH_LABEL: launchLabel(settings.launchAt),
      INVITE_URL: inviteUrl(code),
      STATUS_URL: statusPath(code),
    }, { key: `wl-welcome-${e}`, unsubscribeUrl: unsubscribeUrl("waitlist", e) });
  }
  return go(statusPath(code));
}
