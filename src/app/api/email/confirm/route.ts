import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyLink } from "@/lib/email";

/** Newsletter double opt-in: /api/email/confirm?e=<email>&t=<signature> */
export async function GET(request: NextRequest) {
  const e = request.nextUrl.searchParams.get("e") ?? "";
  const t = request.nextUrl.searchParams.get("t") ?? "";
  const done = (status: string) => NextResponse.redirect(new URL(`/?newsletter=${status}`, request.url), { headers: { "X-Robots-Tag": "noindex" } });
  if (!verifyLink("newsletter-confirm", e, t)) return done("invalid");
  const { error } = await createAdminClient()
    .from("newsletter_subscribers")
    .update({ confirmed_at: new Date().toISOString(), unsubscribed_at: null })
    .eq("email", e)
    .is("confirmed_at", null);
  if (error) console.error("[newsletter.confirm]", error.code, error.message);
  return done(error ? "error" : "confirmed");
}
