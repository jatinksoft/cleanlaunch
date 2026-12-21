import { ImageResponse } from "next/og";
import { ICON_SVG } from "@/components/brand-art";

export const alt = "Launchevo: the startup launch & growth platform";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg, #1b1340 0%, #0c0a09 60%)", color: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 36, fontWeight: 800 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${ICON_SVG}</svg>`).toString("base64")}`} width={64} height={64} alt="" />
          <div style={{ display: "flex" }}>Launch<span style={{ color: "#e7d3b5" }}>evo</span></div>
        </div>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2, maxWidth: 950 }}>
          Where great products get their first 1,000 fans.
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#e7d3b5" }}>LAUNCH. EVOLVE. GROW.</div>
      </div>
    ),
    size,
  );
}
