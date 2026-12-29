import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { env } from "@/lib/env";
import { getProductBySlug } from "@/lib/products";

export const alt = "Product on Launchevo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Night sky with the Launchevo logo, drawn by scripts/share-art.mjs. */
const backdrop = `data:image/jpeg;base64,${await readFile(join(process.cwd(), "public/share/product.jpg"), "base64")}`;

/** The logo as PNG or JPEG (the renderer leaves WebP blank), or null: a slow or missing logo must never leave the product without a card. */
async function logoData(url: string | null | undefined) {
  // Only our own storage: the address is saved by the maker, and the server must not open just any link.
  if (!url?.startsWith(`${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: "error" });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !/^image\/(png|jpeg)$/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Auto-generated share card for every product: no designer needed, always up to date. */
export default async function ProductOg({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  const name = short(p?.name ?? "Launchevo", 40);
  const logo = await logoData(p?.logo_url);
  const votes = p?.upvote_count ?? 0;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", color: "#fff" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={backdrop} width={1200} height={630} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
        <div style={{ display: "flex", alignItems: "center", gap: 40, position: "absolute", top: 64, left: 72, width: 1010, height: 400 }}>
          {logo ? (
            <div style={{ width: 200, height: 200, flexShrink: 0, borderRadius: 44, display: "flex", alignItems: "center", justifyContent: "center", background: "#fff" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} width={172} height={172} style={{ objectFit: "contain", borderRadius: 28 }} alt="" />
            </div>
          ) : (
            <div style={{ width: 200, height: 200, flexShrink: 0, borderRadius: 44, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 104, background: "linear-gradient(135deg, #8b6cff, #4a2bc9)" }}>
              {[...name][0].toUpperCase()}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", width: 770 }}>
            <div style={{ display: "flex", fontSize: name.length > 18 ? 58 : 80, lineHeight: 1.08, letterSpacing: -2, wordBreak: "break-word" }}>{name}</div>
            <div style={{ display: "flex", fontSize: 34, lineHeight: 1.35, color: "#e0dbf7", marginTop: 14 }}>{short(p?.tagline ?? "Discover new products", 90)}</div>
            {votes > 0 && (
              <div style={{ display: "flex", marginTop: 26 }}>
                <div style={{ display: "flex", padding: "10px 26px", borderRadius: 40, fontSize: 28, background: "#fff", color: "#4a2bc9" }}>{`▲ ${votes} ${votes === 1 ? "upvote" : "upvotes"}`}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
