import { ICON_SVG } from "@/components/brand-art";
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
<svg x="12" y="13" width="28" height="28" viewBox="0 0 64 64">${ICON_SVG}</svg>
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
