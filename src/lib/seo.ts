import type { Metadata } from "next";

/**
 * Open Graph for a page. A page's `openGraph` replaces the layout's whole object (no deep merge) and
 * drops the file-based /opengraph-image, so every page that sets one goes through here.
 */
/** Raise it when the picture changes: WhatsApp and LinkedIn keep the old one for as long as its address stays the same. */
const SHARE_VERSION = 2;

export function pageOpenGraph(url: string, extra: { type?: "website" | "profile"; title?: string; description?: string } = {}): NonNullable<Metadata["openGraph"]> {
  return { type: "website", siteName: "Launchevo", locale: "en_US", url, images: [{ url: `/opengraph-image?v=${SHARE_VERSION}`, width: 1200, height: 630, alt: "Launchevo: launch your startup, get found, keep growing" }], ...extra };
}
