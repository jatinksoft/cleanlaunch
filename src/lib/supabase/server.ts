import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { env } from "@/lib/env";

/** Supabase client for Server Components, Server Actions and Route Handlers. Respects RLS. */
export async function createClient() {
  // Session data is per request. connection() makes that explicit, so auth's clock checks
  // (getClaims compares the token expiry with Date.now) never run inside a prerender,
  // including runtime prefetches where cookies are already available.
  await connection();
  const cookieStore = await cookies();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component (read-only cookies). Safe to ignore:
          // proxy.ts refreshes the session on every request.
        }
      },
    },
  });
}
