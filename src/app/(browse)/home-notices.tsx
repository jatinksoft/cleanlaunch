"use client";

import { useSearchParams } from "next/navigation";

/** One-off notices from redirects (?welcome=1, ?newsletter=…). Read on the client so the page stays static. */
export function HomeNotices() {
  const sp = useSearchParams();
  const welcome = sp.get("welcome") === "1";
  const newsletter = sp.get("newsletter");
  return (
    <>
      {welcome && <p className="notice" role="status">Welcome to Launchevo! Upvote what you like, or launch your own product.</p>}
      {newsletter === "confirmed" && <p className="notice" role="status">You&apos;re subscribed! The best launches will land in your inbox every week.</p>}
      {newsletter === "invalid" && <p className="notice" role="alert">That confirmation link is invalid. Please subscribe again.</p>}
      {sp.get("account") === "deleted" && <p className="notice" role="status">Your account and its data have been deleted.</p>}
    </>
  );
}
