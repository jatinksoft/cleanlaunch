import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyLink } from "@/lib/email";

const KINDS = ["activity", "newsletter", "waitlist", "campaign"] as const;
type Kind = (typeof KINDS)[number];

/** Apply an unsubscribe. Returns false for a bad / forged link. */
async function apply(kind: Kind, subject: string, token: string) {
  if (!verifyLink(`unsub-${kind}`, subject, token)) return false;
  const admin = createAdminClient();
  if (kind === "campaign") {
    // Campaign mail: one suppression list for every future campaign, whatever list the address came from.
    const { error } = await admin.from("email_suppressions").upsert({ email: subject.toLowerCase(), reason: "unsubscribe" }, { onConflict: "email", ignoreDuplicates: true });
    if (error) console.error("[unsubscribe] campaign", error.code, error.message);
    return !error;
  }
  const now = new Date().toISOString();
  const { error } =
    kind === "activity"
      ? await admin.from("profiles").update({ email_activity: false }).eq("id", subject)
      : await admin.from(kind === "waitlist" ? "waitlist" : "newsletter_subscribers").update({ unsubscribed_at: now }).eq("email", subject);
  if (error) console.error("[unsubscribe]", kind, error.code, error.message);
  return !error;
}

function read(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const k = q.get("k") as Kind;
  return { kind: KINDS.includes(k) ? k : null, subject: q.get("s") ?? "", token: q.get("t") ?? "" };
}

/** Link in the email footer: show a confirm page (link scanners must not unsubscribe people). */
export function GET(request: NextRequest) {
  const url = new URL("/unsubscribe", request.url);
  request.nextUrl.searchParams.forEach((v, k) => url.searchParams.set(k, v));
  return NextResponse.redirect(url);
}

/** One-click unsubscribe (RFC 8058, Gmail/Yahoo) and the confirm button on /unsubscribe. */
export async function POST(request: NextRequest) {
  const { kind, subject, token } = read(request);
  const ok = kind ? await apply(kind, subject, token) : false;
  const fromForm = (request.headers.get("content-type") ?? "").includes("form") && request.headers.get("sec-fetch-mode") === "navigate";
  if (fromForm) return NextResponse.redirect(new URL(`/unsubscribe?done=${ok ? "1" : "0"}`, request.url), 303);
  return new Response(null, { status: ok ? 200 : 400 });
}
