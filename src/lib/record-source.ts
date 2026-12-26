import "server-only";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasServerEnv } from "@/lib/server-env";
import { SOURCE_COOKIE, parseSource, type SignupSource } from "@/lib/signup-source";

/** Read during the request; saving happens later, inside after(). */
export async function readSource(): Promise<SignupSource> {
  return parseSource((await cookies()).get(SOURCE_COOKIE)?.value);
}

/**
 * Save where a new sign-up came from, once: a second call for the same person changes nothing.
 * Never throws, because statistics must not break a sign-up. Quiet until migration 0041 has run.
 */
export async function recordSource(who: { userId: string } | { waitlistEmail: string }, source: SignupSource): Promise<void> {
  if (!hasServerEnv("SUPABASE_SECRET_KEY")) return;
  try {
    const admin = createAdminClient();
    let key: { user_id: string } | { waitlist_id: string };
    if ("userId" in who) key = { user_id: who.userId };
    else {
      const { data } = await admin.from("waitlist").select("id").eq("email", who.waitlistEmail).maybeSingle();
      if (!data) return;
      key = { waitlist_id: data.id as string };
    }
    const { error } = await admin.from("signup_sources").upsert({ ...key, ...source }, { onConflict: Object.keys(key)[0], ignoreDuplicates: true });
    if (error && error.code !== "42P01" && error.code !== "PGRST205") console.error("[signup.source]", error.code, error.message);
  } catch (e) {
    console.error("[signup.source]", e);
  }
}
