import type { MetadataRoute } from "next";

/** Web app manifest: name, colours and icons when the site is installed or pinned. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Launchevo: the startup launch & growth platform",
    short_name: "Launchevo",
    description: "Launch your startup free, collect upvotes and reviews from early adopters, and discover new software every week.",
    start_url: "/",
    display: "standalone",
    background_color: "#fafaf9",
    theme_color: "#5b3df5",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
