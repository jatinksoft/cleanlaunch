import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { currentWeek, isValidWeek } from "@/lib/weeks";
import { utmOnly } from "@/lib/signup-source";
import { PREVIEW_COOKIE, PREVIEW_OFF, hasValidPreview, isOpenDuringPrelaunch, isPrelaunch } from "@/lib/prelaunch-gate";

export async function proxy(request: NextRequest) {
  const moved = legacyRedirect(request);
  if (moved) return NextResponse.redirect(moved, 308);
  const gate = await prelaunchGate(request);
  // Closed for visitors: a signed-in admin still gets in, unless they chose to look as a visitor.
  if (gate && (isLanding(request) || request.cookies.get(PREVIEW_COOKIE)?.value === PREVIEW_OFF)) return gate;
  return updateSession(request, gate);
}

const isLanding = ({ nextUrl: { pathname } }: NextRequest) => pathname === "/launch" || pathname.startsWith("/launch/");

/**
 * Pre-launch mode (admin switch): visitors only see /launch; admins see everything.
 * When the mode is off, /launch sends people to the real site (admins can still preview it).
 */
async function prelaunchGate(request: NextRequest): Promise<NextResponse | null> {
  const { pathname, search } = request.nextUrl;
  const landing = isLanding(request);
  if (!landing && isOpenDuringPrelaunch(pathname)) return null;
  const on = await isPrelaunch();
  if (on === landing) return null; // on + landing, or off + any normal page
  if (await hasValidPreview(request.cookies.get(PREVIEW_COOKIE)?.value)) return null;
  const url = request.nextUrl.clone();
  url.pathname = on ? "/launch" : "/";
  url.search = on && pathname === "/" ? search : utmOnly(request.nextUrl); // keep ?ref= on the home link
  return NextResponse.redirect(url, 307);
}

/**
 * Pages that used to vary by query string now have their own path, so each one is a separate,
 * cacheable CDN entry: /?week= → /week/<w>, /launches?category= → /launches/<c>,
 * /u/<name>?tab=upvoted → /u/<name>/upvoted. The current or a future week goes to "/week".
 */
const SLUGISH = /^[a-z0-9-]{1,60}$/;

function legacyRedirect(request: NextRequest): URL | null {
  const { pathname, searchParams } = request.nextUrl;
  let target: string | null = null;
  let param: string | null = null;
  let step: string | null = null;
  if (pathname === "/launches" && searchParams.has("category")) {
    const c = searchParams.get("category") ?? "";
    target = SLUGISH.test(c) ? `/launches/${c}` : "/launches";
    param = "category";
  } else if (/^\/u\/[a-z0-9_]{3,30}$/.test(pathname) && searchParams.get("tab") === "upvoted") {
    target = `${pathname}/upvoted`;
    param = "tab";
  } else if (pathname === "/" && searchParams.has("week")) {
    param = "week";
    const w = searchParams.get("week");
    target = isValidWeek(w) && w < currentWeek() ? `/week/${w}` : "/week";
  } else if (/^\/p\/[a-z0-9-]{1,80}\/media$/.test(pathname)) {
    // Screenshots moved into the product form (Details step).
    target = pathname.slice(0, -"/media".length) + "/edit";
    step = "media";
  } else if (pathname.startsWith("/week/")) {
    const w = pathname.slice(6);
    if (isValidWeek(w) && w >= currentWeek()) target = "/week";
  }
  if (!target) return null;
  const url = request.nextUrl.clone();
  url.pathname = target;
  if (param) url.searchParams.delete(param);
  if (step) url.searchParams.set("step", step);
  return url;
}

export const config = {
  // Skip static assets and images so they stay fast and cacheable.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)"],
};
