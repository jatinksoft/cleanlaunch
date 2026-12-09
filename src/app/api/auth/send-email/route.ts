import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mailer";
import { hasServerEnv, serverEnv } from "@/lib/server-env";

/**
 * Supabase Auth "Send Email" hook: Supabase calls this instead of using its own mailer,
 * so every auth email (confirm signup, reset password, magic link, email change) goes out
 * through the provider set in /admin/email (or Resend from the env) with CleanLaunch branding.
 * Enable in Supabase: Authentication -> Hooks -> Send Email -> HTTPS -> https://<domain>/api/auth/send-email
 */

type Payload = {
  user: { email: string; new_email?: string };
  email_data: {
    token: string;
    token_hash: string;
    token_new?: string;
    token_hash_new?: string;
    redirect_to: string;
    email_action_type: "signup" | "recovery" | "invite" | "magiclink" | "email_change" | "reauthentication" | "email" | (string & {});
  };
};

/** Standard Webhooks signature check (what Supabase hooks use). */
function verify(raw: string, headers: Headers): boolean {
  const id = headers.get("webhook-id");
  const ts = headers.get("webhook-timestamp");
  const sigHeader = headers.get("webhook-signature");
  if (!id || !ts || !sigHeader) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false; // replay protection: 5 min

  const secret = serverEnv("SEND_EMAIL_HOOK_SECRET").replace(/^v1,/, "").replace(/^whsec_/, "");
  const expected = createHmac("sha256", Buffer.from(secret, "base64")).update(`${id}.${ts}.${raw}`).digest("base64");
  const a = Buffer.from(expected);
  return sigHeader.split(" ").some((part) => {
    const b = Buffer.from(part.replace(/^v1,/, ""));
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

const fail = (status: number, message: string) =>
  Response.json({ error: { http_code: status, message } }, { status });

/** Where the user should land after confirming: keep our `next` param, never an external URL. */
function nextFrom(redirectTo: string, fallback: string) {
  try {
    const next = new URL(redirectTo).searchParams.get("next");
    return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
  } catch {
    return fallback;
  }
}

function link(tokenHash: string, type: string, next: string) {
  const q = new URLSearchParams({ token_hash: tokenHash, type, next });
  return `${env.NEXT_PUBLIC_SITE_URL}/auth/confirm?${q}`;
}

export async function POST(request: Request) {
  if (!hasServerEnv("SEND_EMAIL_HOOK_SECRET")) return fail(500, "Email hook not configured");
  const raw = await request.text();
  if (!verify(raw, request.headers)) return fail(401, "Invalid signature");

  let p: Payload;
  try {
    p = JSON.parse(raw);
  } catch {
    return fail(400, "Bad payload");
  }
  const { user, email_data: d } = p;
  const jobs: Promise<boolean>[] = [];

  switch (d.email_action_type) {
    case "signup":
      jobs.push(sendMail(user.email, "auth-signup", { CONFIRM_URL: link(d.token_hash, "signup", nextFrom(d.redirect_to, "/welcome")), CODE: d.token }));
      break;
    case "recovery":
      jobs.push(sendMail(user.email, "auth-recovery", { RESET_URL: link(d.token_hash, "recovery", "/reset-password") }));
      break;
    case "magiclink":
    case "email":
      jobs.push(sendMail(user.email, "auth-magiclink", { LOGIN_URL: link(d.token_hash, "magiclink", nextFrom(d.redirect_to, "/dashboard")), CODE: d.token }));
      break;
    case "invite":
      jobs.push(sendMail(user.email, "auth-invite", { INVITE_URL: link(d.token_hash, "invite", "/welcome") }));
      break;
    case "email_change": {
      // Supabase naming: token_hash -> NEW address, token_hash_new -> CURRENT address (secure email change).
      if (user.new_email && d.token_hash) {
        jobs.push(sendMail(user.new_email, "auth-email-change-new", { NEW_EMAIL: user.new_email, CONFIRM_URL: link(d.token_hash, "email_change", "/settings") }));
      }
      if (d.token_hash_new) {
        jobs.push(sendMail(user.email, "auth-email-change-current", { NEW_EMAIL: user.new_email ?? "a new address", CONFIRM_URL: link(d.token_hash_new, "email_change", "/settings") }));
      }
      break;
    }
    case "reauthentication":
      jobs.push(sendMail(user.email, "auth-reauth", { CODE: d.token }));
      break;
    default:
      // Newer Supabase notice types (e.g. security notifications) we don't template: acknowledge, don't block auth.
      console.warn("[auth-email] unhandled type", d.email_action_type);
      return Response.json({});
  }

  const results = await Promise.all(jobs);
  if (results.some((ok) => !ok)) return fail(500, "Email provider error"); // Supabase shows the user an error
  return Response.json({});
}
