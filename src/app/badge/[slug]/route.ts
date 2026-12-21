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
<svg x="12" y="13" width="28" height="28" viewBox="0 0 64 64"><defs><linearGradient id="bdgib" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6a52f0"/><stop offset="1" stop-color="#2a2180"/></linearGradient></defs> <rect width="64" height="64" rx="15" fill="url(#bdgib)"/> <g transform="translate(13.3 3.4) scale(.55)"><defs> <linearGradient id="bdgir" x1="-2" y1="0" x2="14" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#e2d9ff"/><stop offset=".55" stop-color="#b9a6ff"/><stop offset="1" stop-color="#8b6cff"/></linearGradient> <linearGradient id="bdgif" x1="0" y1="60" x2="0" y2="80" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff3c4"/><stop offset=".35" stop-color="#ffb547"/><stop offset="1" stop-color="#ff7a3d" stop-opacity="0"/></linearGradient> <radialGradient id="bdgig" cx="41.5" cy="66" r="13" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffb547" stop-opacity=".35"/><stop offset="1" stop-color="#ffb547" stop-opacity="0"/></radialGradient> <radialGradient id="bdgis" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#f1eff4"/><stop offset="1" stop-color="#d9d5e0"/></radialGradient> </defs> <path d="M6 27h20v51h36v18H6z" fill="#fbf8f3"/> <path d="M26 44h3.5" stroke="#fbf8f3" stroke-width="2.6" stroke-linecap="round"/> <circle cx="41.5" cy="66" r="13" fill="url(#bdgig)"/> <path d="M37.8 58.5C38.5 66 40 72 41.5 79 43 72 44.5 66 45.2 58.5z" fill="url(#bdgif)"/> <g fill="url(#bdgis)"><circle cx="29.5" cy="76.4" r="2.6"/><circle cx="33.6" cy="75" r="3.6"/><circle cx="38.4" cy="73.6" r="4.4"/><circle cx="44.6" cy="73.4" r="4.6"/><circle cx="50" cy="74.8" r="3.8"/><circle cx="54.6" cy="76.4" r="2.8"/><circle cx="58.4" cy="77.2" r="1.9"/><circle cx="41.5" cy="70.6" r="3.2"/></g> <g transform="translate(33 8) scale(1.4 1)"><path d="M6 0C9.6 4.2 11 10 11 16.5V40l3.2 6.6V51H-2.2v-4.4L1 40V16.5C1 10 2.4 4.2 6 0z" fill="url(#bdgir)"/><path d="M1 30.5h10v2.6H1z" fill="#fff" fill-opacity=".55"/><path d="M6 0C7.4 1.6 8.6 3.4 9.4 5.5H2.6C3.4 3.4 4.6 1.6 6 0z" fill="#fff" fill-opacity=".35"/></g></g></svg>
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
