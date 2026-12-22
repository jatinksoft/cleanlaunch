import { createClient as createAnon } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/** Embeddable "Featured on Launchevo" SVG badge with live upvote count. Public, cacheable, no cookies. */
export async function GET(_req: Request, { params }: RouteContext<"/badge/[slug]">) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return new Response("Not found", { status: 404 });

  const supabase = createAnon(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false },
  });
  const { data } = await supabase.from("products").select("upvote_count, status").eq("slug", slug).maybeSingle();
  if (!data || data.status !== "approved") return new Response("Not found", { status: 404 });

  const count = Number(data.upvote_count) || 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="54" viewBox="0 0 220 54" role="img" aria-label="Featured on Launchevo, ${count} upvotes">
<rect x="0.5" y="0.5" width="219" height="53" rx="12" fill="#ffffff" stroke="#e7e5e4"/>
<svg x="12" y="13" width="28" height="28" viewBox="0 0 64 64"><defs><linearGradient id="bdgbg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6a52f0"/><stop offset="1" stop-color="#2a2180"/></linearGradient><linearGradient id="bdgrk" x1="0" y1="0" x2="12" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#d6caff"/><stop offset="1" stop-color="#9c82ff"/></linearGradient><linearGradient id="bdgfl" x1="0" y1="24" x2="0" y2="31" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff3c4"/><stop offset=".4" stop-color="#ffb547"/><stop offset="1" stop-color="#ff7a3d" stop-opacity="0"/></linearGradient><linearGradient id="bdggold" x1="30" y1="30" x2="56" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#ff9a3d"/></linearGradient><radialGradient id="bdgglow" cx="42.5" cy="29" r="7" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffb547" stop-opacity=".45"/><stop offset="1" stop-color="#ffb547" stop-opacity="0"/></radialGradient></defs><rect width="64" height="64" rx="15" fill="url(#bdgbg)"/><path d="M10 20h9.4v26.8H29.6V54H10z" fill="#fbf8f3"/><circle cx="42.5" cy="29" r="7" fill="url(#bdgglow)"/><path d="M40.9 24.6C41.3 27 41.9 29 42.5 31 43.1 29 43.7 27 44.1 24.6z" fill="url(#bdgfl)"/><g transform="translate(39.98 3.3) scale(.42)"><path d="M6 0C9.6 4.2 11 10 11 16.5V40l3.2 6.6V51H-2.2v-4.4L1 40V16.5C1 10 2.4 4.2 6 0z" fill="url(#bdgrk)"/><path d="M1 30.5h10v2.6H1z" fill="#6a52f0" fill-opacity=".45"/></g><path d="M33.9 41H51.1A8.6 8.6 0 1 0 48.86 46.85" fill="none" stroke="url(#bdggold)" stroke-width="6.6" stroke-linecap="butt"/><g fill="#fff"><circle cx="38.6" cy="31.6" r="1.5"/><circle cx="40.6" cy="30.7" r="1.9"/><circle cx="42.9" cy="30.3" r="2.1"/><circle cx="45.1" cy="30.9" r="1.8"/><circle cx="47" cy="31.8" r="1.3"/></g></svg>
<text x="50" y="24" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="9" font-weight="700" letter-spacing="0.08em" fill="#57534e">FEATURED ON</text>
<text x="50" y="40" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="15" font-weight="800" fill="#1c1917">Launchevo</text>
<line x1="160" y1="12" x2="160" y2="42" stroke="#e7e5e4"/>
<path d="M184 20l6 7h-12z" fill="#5b3df5"/>
<text x="184" y="42" text-anchor="middle" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="13" font-weight="800" fill="#1c1917">${count}</text>
</svg>`;
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=86400",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
}
