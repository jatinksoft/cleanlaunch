import { after, NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeRedirect } from "@/lib/safe-redirect";
import { readSource, recordSource } from "@/lib/record-source";

const NEW_ACCOUNT_MS = 10 * 60_000;

/** Handles email confirmation, password reset and OAuth redirects (PKCE code exchange). */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeRedirect(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // A Google or GitHub account is created on the way here, so this is where its source is saved.
      const { id, created_at } = data.user;
      if (Date.now() - Date.parse(created_at) < NEW_ACCOUNT_MS) {
        const source = await readSource();
        after(() => recordSource({ userId: id }, source));
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=link`);
}
