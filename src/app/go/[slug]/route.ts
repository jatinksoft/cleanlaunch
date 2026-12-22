import { after, NextResponse, type NextRequest } from "next/server";
import { getProductBySlug } from "@/lib/products";
import { getVisitor, recordProductEvent } from "@/lib/track";
import { allowRequest, clientIp } from "@/lib/rate-limit";

/**
 * Outbound link: /go/<slug> -> product website (+ ref param), counting the click.
 * Only redirects to the URL stored for an approved product, so it can't be used as an open redirect.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/go/[slug]">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product || product.status !== "approved") {
    return NextResponse.redirect(new URL("/launches", request.url));
  }

  const visitor = await getVisitor();
  const fromAd = request.nextUrl.searchParams.get("ad") === "1";
  after(async () => {
    await recordProductEvent(product.id, "click", visitor); // don't delay the redirect
    if (fromAd) await recordProductEvent(product.id, "ad_click", visitor);
  });

  const target = new URL(product.website_url);
  if (!target.searchParams.has("ref")) target.searchParams.set("ref", "launchevo");
  return NextResponse.redirect(target, { status: 302, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
}

/** Click beacon from a Premium link that goes straight to the site: count it, no redirect. */
export async function POST(request: NextRequest, { params }: RouteContext<"/go/[slug]">) {
  const { slug } = await params;
  // Clicks are also de-duplicated per visitor in the database; this stops scripted floods early.
  const ip = clientIp(request.headers);
  if (!allowRequest(`go:${ip}`, 30, 60_000)) return new Response(null, { status: 204 });
  const product = await getProductBySlug(slug);
  if (product?.status === "approved") {
    const visitor = await getVisitor();
    after(() => recordProductEvent(product.id, "click", visitor));
  }
  return new Response(null, { status: 204 });
}
