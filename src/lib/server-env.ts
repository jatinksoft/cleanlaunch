import "server-only";

type ServerKey =
  | "SUPABASE_SECRET_KEY"
  | "RAZORPAY_KEY_ID"
  | "RAZORPAY_KEY_SECRET"
  | "RAZORPAY_WEBHOOK_SECRET"
  | "RESEND_API_KEY"
  | "EMAIL_FROM"
  | "ADMIN_EMAIL"
  | "SEND_EMAIL_HOOK_SECRET"
  | "CRON_SECRET"
  | "PAGESPEED_API_KEY";

/** Read a server-only secret lazily, so builds work without keys and a missing key fails loudly at use. */
export function serverEnv(key: ServerKey): string {
  const v = process.env[key];
  if (!v) throw new Error(`Missing server env ${key}. Add it to .env.local (never commit it).`);
  return v;
}

export function hasServerEnv(...keys: ServerKey[]): boolean {
  return keys.every((k) => Boolean(process.env[k]));
}
