import { ImageResponse } from "next/og";
import { getProductBySlug } from "@/lib/products";

export const alt = "Product on CleanLaunch";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Auto-generated share card for every product: no designer needed, always up to date. */
export default async function ProductOg({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  const name = p?.name ?? "CleanLaunch";
  const tagline = p?.tagline ?? "Discover new products";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg, #1b1340 0%, #0c0a09 65%)", color: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 32 }}>
          {p?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.logo_url} width={140} height={140} style={{ borderRadius: 32, objectFit: "cover" }} alt="" />
          ) : (
            <div style={{ width: 140, height: 140, borderRadius: 32, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 72, fontWeight: 800, background: "linear-gradient(135deg, #5b3df5, #c6ff3d)" }}>
              {name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 820 }}>
            <div style={{ fontSize: 72, fontWeight: 800, letterSpacing: -2 }}>{name.slice(0, 40)}</div>
            <div style={{ fontSize: 34, color: "#d6d3d1", marginTop: 8 }}>{tagline.slice(0, 90)}</div>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30 }}>
          <div style={{ display: "flex", color: "#c6ff3d" }}>▲ {p?.upvote_count ?? 0} upvotes</div>
          <div style={{ display: "flex", fontWeight: 800 }}>CleanLaunch</div>
        </div>
      </div>
    ),
    size,
  );
}
