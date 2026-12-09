import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Cookie-less anon client for PUBLIC data (approved products, categories, prices, ads).
 * RLS still applies (anon role). Because it doesn't read the request, results can be cached
 * across visitors with unstable_cache. Never use it for anything user-specific.
 */
export const publicDb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
