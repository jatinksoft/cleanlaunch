import { z } from "zod";

/**
 * Public env — safe in the browser. Validated once at import so a misconfigured
 * deploy fails fast instead of failing at random later.
 * Note: NEXT_PUBLIC_* must be referenced literally so Next can inline them.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  // No trailing slash: every link is built as `${site}/path`, and "https://x.com/" would give "//path".
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000").transform((u) => u.replace(/\/+$/, "")),
});

export const env = publicSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});
