import { Suspense } from "react";
import type { Metadata } from "next";
import { HomeNotices } from "./home-notices";
import { LaunchesView } from "./launches/launches-view";

export const metadata: Metadata = {
  title: { absolute: "Launchevo: launch your product & discover new tools every week" },
  description: "A weekly launch board for new software. Launch free, collect upvotes and reviews from early adopters, and get found on Google and in AI answers.",
  alternates: { canonical: "/" },
};

/**
 * The site opens on All launches. Fully prerendered and served from the CDN: the view is cached and
 * refreshes through the board tag; one-off notices (?welcome=1, ?newsletter=…) are read on the client.
 * This week's live board lives at /week.
 */
export default function HomePage() {
  return (
    <>
      <Suspense fallback={null}>
        <HomeNotices />
      </Suspense>
      <LaunchesView />
    </>
  );
}
