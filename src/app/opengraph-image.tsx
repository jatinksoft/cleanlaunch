import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "Launchevo: launch your startup, get found, keep growing";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

/** Drawn by scripts/share-art.mjs. Raise SHARE_VERSION in lib/seo.ts when the picture changes. */
const picture = await readFile(join(process.cwd(), "public/share/launchevo.jpg"));

export default function OgImage() {
  return new Response(new Uint8Array(picture), { headers: { "Content-Type": contentType } });
}
