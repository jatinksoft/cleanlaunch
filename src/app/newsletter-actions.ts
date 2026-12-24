"use server";

import { z } from "zod";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signLink, unsubscribeUrl } from "@/lib/email";
import { sendMail } from "@/lib/mailer";
import { env } from "@/lib/env";
import { hasServerEnv } from "@/lib/server-env";
import { headers } from "next/headers";
import { allowRequest, clientIp } from "@/lib/rate-limit";
import { isDisposableEmail } from "@/lib/disposable-email";
import { verifyEmailAddress } from "@/lib/email-check";

export type NewsletterState = { ok?: boolean; error?: string };

export async function subscribe(_prev: NewsletterState, formData: FormData): Promise<NewsletterState> {
  if (formData.get("company")) return { ok: true }; // honeypot: bots fill hidden fields
  const email = z.email().max(254).safeParse(String(formData.get("email") ?? "").trim());
  if (!email.success) return { error: "Enter a valid email address." };
  if (isDisposableEmail(email.data)) return { error: "Please use your real email address, not a temporary inbox." };
  // Each signup sends an email: cap per IP so the form can't be used to spam inboxes.
  const ip = clientIp(await headers());
  if (!allowRequest(`newsletter:${ip}`, 5, 10 * 60_000)) return { error: "Too many tries. Please wait a few minutes." };
  const real = await verifyEmailAddress(email.data);
  if (!real.ok) return { error: real.error };

  const supabase = await createClient();
  const { error } = await supabase.rpc("subscribe_newsletter", { p_email: email.data });
  if (error) {
    console.error("[newsletter]", error.code, error.message);
    return { error: "Could not subscribe right now. Please try again." };
  }
  after(() => sendConfirmation(email.data.toLowerCase()));
  return { ok: true }; // same answer whether new or existing: no enumeration
}

/** Double opt-in: email a signed confirm link (at most once per 10 minutes per address). */
async function sendConfirmation(email: string) {
  if (!hasServerEnv("SUPABASE_SECRET_KEY")) return;
  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data: row, error } = await admin
    .from("newsletter_subscribers")
    .update({ confirm_sent_at: new Date().toISOString() })
    .eq("email", email)
    .is("confirmed_at", null)
    .or(`confirm_sent_at.is.null,confirm_sent_at.lt.${cutoff}`)
    .select("email")
    .maybeSingle();
  if (error || !row) return; // already confirmed, throttled, or migration 0013 not run
  const confirm = `${env.NEXT_PUBLIC_SITE_URL}/api/email/confirm?${new URLSearchParams({ e: email, t: signLink("newsletter-confirm", email) })}`;
  await sendMail(email, "newsletter-confirm", { CONFIRM_URL: confirm }, {
    unsubscribeUrl: unsubscribeUrl("newsletter", email),
    key: `nl-confirm-${email}-${cutoff.slice(0, 15)}`,
  });
}
