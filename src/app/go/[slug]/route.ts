import { after, NextResponse, type NextRequest } from "next/server";
import { getProductBySlug } from "@/lib/products";
import { getVisitor, recordProductEvent } from "@/lib/track";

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
  if (!target.searchParams.has("ref")) target.searchParams.set("ref", "cleanlaunch");
  return NextResponse.redirect(target, { status: 302, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
}
