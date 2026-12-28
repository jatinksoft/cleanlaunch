import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { safeRedirect } from "@/lib/safe-redirect";
import { utmOnly } from "@/lib/signup-source";
import { PREVIEW_COOKIE, previewCookie, previewToken } from "@/lib/prelaunch-gate";

/** Routes that require a signed-in user. Real authorization still happens in pages + RLS. */
const PROTECTED_PREFIXES = ["/dashboard", "/submit", "/settings", "/welcome", "/admin"];
const AUTH_PAGES = ["/login", "/signup"];

/** Machine endpoints (webhooks, cron, beacons): no user session needed, skip the auth round-trip. */
const NO_SESSION = ["/api/webhooks/", "/api/cron/", "/api/track", "/api/email/", "/api/auth/send-email", "/api/tools/", "/go/"];
/** The pre-launch landing (/launch, /launch/you) needs no session. Exact match: "/launches" is a normal page. */
const isLanding = (p: string) => p === "/launch" || p.startsWith("/launch/");

/** Supabase keeps the session in "sb-<ref>-auth-token" cookies (chunked as .0, .1 when large). */
const hasAuthCookie = (request: NextRequest) => request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

/** `closed` is set while the site is in pre-launch mode: the answer for everyone who is not an admin. */
export async function updateSession(request: NextRequest, closed: NextResponse | null = null) {
  const { pathname } = request.nextUrl;
  if (NO_SESSION.some((p) => pathname.startsWith(p)) || isLanding(pathname)) return NextResponse.next();

  // Guests (most traffic): no session to refresh, so skip the auth client entirely.
  if (!hasAuthCookie(request)) {
    if (closed) return closed;
    if (PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))) return toLogin(request);
    return NextResponse.next();
  }
  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // IMPORTANT: no code between client creation and getClaims(): it refreshes the session.
  const { data } = await supabase.auth.getClaims();
  const isAuthed = Boolean(data?.claims);

  if (closed) {
    const me = data?.claims ? await supabase.from("profiles").select("role").eq("id", data.claims.sub).maybeSingle() : null;
    const token = me?.data?.role === "admin" ? await previewToken() : null;
    if (!token) {
      response.cookies.getAll().forEach((c) => closed.cookies.set(c)); // keep a session that was just refreshed
      return closed;
    }
    response.cookies.set(PREVIEW_COOKIE, token, previewCookie()); // the next requests skip the role read
  }

  if (!isAuthed && PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))) return toLogin(request);

  if (isAuthed && AUTH_PAGES.includes(pathname)) {
    return NextResponse.redirect(new URL(safeRedirect(request.nextUrl.searchParams.get("next")), request.nextUrl));
  }

  return response;
}

function toLogin(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}${utmOnly(request.nextUrl).replace("?", "&")}`;
  return NextResponse.redirect(url);
}
