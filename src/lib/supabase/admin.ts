import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { serverEnv } from "@/lib/server-env";

/**
 * Service-role client: BYPASSES RLS. Only for trusted server code (payments, webhooks, emails).
 * Every caller must do its own authorization checks first.
 */
export function createAdminClient() {
  return createSupabase(env.NEXT_PUBLIC_SUPABASE_URL, serverEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
