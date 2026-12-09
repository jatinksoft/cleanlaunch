import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthUser = { id: string; email: string | null };

/**
 * Current user from the session JWT, signature-verified with getClaims().
 * With asymmetric JWT signing keys (Supabase default for new projects) this is a local check
 * against cached public keys: no network round-trip per page. With legacy symmetric keys
 * Supabase falls back to a server check, so it is never less secure than getUser().
 * Revocations (ban, sign-out elsewhere) take effect when the short-lived access token expires;
 * bans are additionally enforced by RLS on every write.
 * Cached per request so multiple components can call it cheaply.
 */
export const getUser = cache(async (): Promise<AuthUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
});

/** Use at the top of any protected page / server action. */
export async function requireUser(next?: string) {
  const user = await getUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}
