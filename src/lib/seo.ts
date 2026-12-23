import type { Metadata } from "next";

/**
 * Open Graph for a page. A page's `openGraph` replaces the layout's whole object (no deep merge) and
 * drops the file-based /opengraph-image, so every page that sets one goes through here.
 */
export function pageOpenGraph(url: string, extra: { title?: string; description?: string } = {}): NonNullable<Metadata["openGraph"]> {
  return { type: "website", siteName: "Launchevo", locale: "en_US", url, images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Launchevo" }], ...extra };
}
