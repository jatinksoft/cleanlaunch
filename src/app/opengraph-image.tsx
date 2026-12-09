import { ImageResponse } from "next/og";

export const alt = "CleanLaunch: weekly launch board for new products";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg, #1b1340 0%, #0c0a09 60%)", color: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 36, fontWeight: 800 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: "linear-gradient(135deg, #5b3df5, #c6ff3d)" }} />
          CleanLaunch
        </div>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2, maxWidth: 950 }}>
          Where great products get their first 1,000 fans.
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#c6ff3d" }}>Launch · Upvote · Get discovered</div>
      </div>
    ),
    size,
  );
}
