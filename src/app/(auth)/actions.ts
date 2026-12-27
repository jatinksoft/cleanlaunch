"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { safeRedirect } from "@/lib/safe-redirect";
import { rememberReturnTo } from "@/lib/return-to";
import { rememberPendingEmail, readPendingEmail } from "@/lib/pending-email";
import { forgotSchema, loginSchema, resetSchema, signupSchema } from "@/lib/validation/auth";
import { notifyUser } from "@/lib/notify";
import { headers } from "next/headers";
import { after } from "next/server";
import { readSource, recordSource } from "@/lib/record-source";
import { allowRequest, clientIp } from "@/lib/rate-limit";
import { verifyEmailAddress } from "@/lib/email-check";

export type FormState = {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Signed in: the form does a full page load here, so the root layout (header) renders as the user. */
  redirectTo?: string;
};

// Generic messages so we don't reveal whether an email is registered (user enumeration).
const GENERIC_LOGIN_ERROR = "Invalid email or password.";

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    console.error("[auth.login]", { code: error.code, status: error.status });
    if (error.code === "email_not_confirmed") {
      await rememberPendingEmail(parsed.data.email);
      redirect("/check-email?reason=unconfirmed");
    }
    if (error.status === 429) return { error: "Too many attempts. Please wait a minute and try again." };
    return { error: GENERIC_LOGIN_ERROR };
  }

  revalidatePath("/", "layout");
  // A client-side redirect keeps the root layout from before sign-in, so the header's user slot
  // stayed empty. A full load renders every layout fresh with the new session cookies.
  return { redirectTo: safeRedirect(formData.get("next")) };
}

export async function signup(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const { name, email, password } = parsed.data;
  // Each try may use a verification credit and sends an email: cap per IP before anything else.
  if (!allowRequest(`signup:${clientIp(await headers())}`, 10, 10 * 60_000)) return { error: "Too many attempts. Please try again later." };
  const real = await verifyEmailAddress(email);
  if (!real.ok) return { fieldErrors: { email: [real.error] } };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: name },
      emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/welcome`,
    },
  });

  if (error && error.code !== "user_already_exists") {
    // Server-side log only (never sent to the browser).
    console.error("[auth.signup]", { code: error.code, status: error.status, message: error.message });
    if (error.code === "weak_password") return { error: "Password is too weak or has been leaked. Choose another." };
    if (error.status === 429) return { error: "Too many attempts. Please try again later." };
    return { error: "Could not create account. Please try again." };
  }

  // For an address that already has an account Supabase returns a stand-in user without identities: nothing to record.
  const newId = data.user?.identities?.length ? data.user.id : null;
  if (newId) {
    const source = await readSource();
    after(() => recordSource({ userId: newId }, source));
  }

  // Same flow whether or not the email already exists (no user enumeration).
  await rememberPendingEmail(email);
  await rememberReturnTo(formData.get("next"));
  redirect("/check-email");
}

export async function resendConfirmation(): Promise<FormState> {
  const email = await readPendingEmail();
  if (!email) return { error: "Session expired. Please sign up or log in again." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/welcome` },
  });
  if (error) {
    console.error("[auth.resend]", { code: error.code, status: error.status });
    if (error.status === 429) return { error: "Please wait a minute before requesting another email." };
    return { error: "Could not resend the email. Please try again shortly." };
  }
  return { success: "Sent! Check your inbox (and spam folder)." };
}

export async function forgotPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = forgotSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/reset-password`,
  });
  if (error) console.error("[auth.forgot]", { code: error.code, status: error.status });
  return { success: "If an account exists for that email, a reset link is on its way." };
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { error: "New password must be different from the old one." };
    return { error: "Could not update password. The link may have expired." };
  }

  // Security notice: if someone else changed it, the owner finds out right away.
  const when = new Date();
  await notifyUser(data.user.id, null, {
    template: "security-password-changed",
    vars: { WHEN: `${when.toUTCString().replace(" GMT", "")} UTC`, RESET_URL: "/forgot-password" },
    key: `pw-changed-${data.user.id}-${when.getTime()}`,
  });

  redirect("/dashboard?password=updated");
}

export async function signInWithOAuth(formData: FormData) {
  const provider = formData.get("provider");
  if (provider !== "google" && provider !== "github") return;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(safeRedirect(formData.get("next")))}` },
  });
  if (error || !data.url) redirect("/login?error=oauth");
  redirect(data.url);
}

