import { cacheLife } from "next/cache";
import { INVESTORS, investorHost } from "@/lib/investors-data";
import { safeFetch } from "@/lib/safe-fetch";

/**
 * GET /api/investor-icon/<slug> → the fund's own logo (favicon), served from our domain.
 * Same rules as /api/directory-icon: only hosts from our investor list, raster only, size-capped,
 * cached on the server for weeks so the favicon service is asked once per fund, not per visit.
 * On failure: 404, and the card shows its initials tile.
 */
const RASTER = /^image\/(png|x-icon|vnd\.microsoft\.icon|jpeg|webp|gif)$/;
const BY_SLUG = new Map(INVESTORS.map((i) => [i.slug, investorHost(i)]));

const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600" } });

export async function GET(_request: Request, { params }: RouteContext<"/api/investor-icon/[slug]">) {
  const { slug } = await params;
  const host = BY_SLUG.get(slug);
  if (!host) return notFound();
  const icon = await fetchIcon(host);
  if (!icon) return notFound();
  return new Response(Buffer.from(icon.data, "base64"), {
    headers: {
      "Content-Type": icon.type,
      "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

async function fetchIcon(host: string): Promise<{ type: string; data: string } | null> {
  "use cache";
  cacheLife("weeks");
  try {
    const res = await safeFetch(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`, {
      accept: "image/png,image/*;q=0.8",
      maxBytes: 150 * 1024,
      timeoutMs: 6000,
      maxRedirects: 3,
    });
    const type = String(res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    // Google answers a generic globe (tiny file) when a site has no icon: treat as missing so initials show.
    if (res.status !== 200 || !RASTER.test(type) || res.body.length < 200 || res.body.length >= 150 * 1024) {
      cacheLife("hours");
      return null;
    }
    return { type, data: Buffer.from(res.body).toString("base64") };
  } catch {
    cacheLife("hours");
    return null;
  }
}
