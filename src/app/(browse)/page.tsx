import { Suspense } from "react";
import type { Metadata } from "next";
import { HomeNotices } from "./home-notices";
import { WeekBoard } from "./week-board";

export const metadata: Metadata = {
  title: { absolute: "CleanLaunch: launch your product & discover new tools every week" },
  description: "A weekly launch board for new software. Launch free, collect upvotes and reviews from early adopters, and get found on Google and in AI answers.",
  alternates: { canonical: "/" },
};

/**
 * Fully prerendered and served from the CDN. The board is a cached component that refreshes the moment
 * an upvote, approval or ad changes it (tags); per-visitor bits (upvote state, guest-only FAQ, notices)
 * are filled in on the client.
 */
export default function HomePage() {
  return (
    <>
      <Suspense fallback={null}>
        <HomeNotices />
      </Suspense>
      <WeekBoard />
    </>
  );
}
