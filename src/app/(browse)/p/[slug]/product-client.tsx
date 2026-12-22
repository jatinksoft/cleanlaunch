"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useViewer } from "@/components/viewer";
import { ReviewForm } from "@/app/p/[slug]/review-form";

/** One-off notices after an edit or a payment redirect. */
export function ProductNotices() {
  const sp = useSearchParams();
  return (
    <>
      {sp.has("saved") && <p className="notice" role="status">Changes saved.</p>}
      {sp.has("paid") && <p className="notice" role="status">Payment received. Your upgrade is live; a receipt is on its way to your inbox.</p>}
    </>
  );
}

type MyReview = { user_id: string; rating: number; body: string | null };

/** Review form for signed-in visitors (prefilled with their review), the login prompt (children) for guests, nothing for the maker. */
export function ReviewGate({ productId, slug, makerId, reviews, children }: { productId: string; slug: string; makerId: string; reviews: MyReview[]; children: React.ReactNode }) {
  const v = useViewer();
  if (!v.ready) return null;
  if (!v.authed) return children;
  if (v.id === makerId) return null;
  const mine = reviews.find((r) => r.user_id === v.id) ?? null;
  return <ReviewForm productId={productId} slug={slug} existing={mine} />;
}

/**
 * Counts one page view (not the maker's own). A beacon after hydration instead of server work,
 * so the page itself stays a static CDN response. The server de-duplicates per visitor per day.
 */
export function ViewBeacon({ productId, makerId }: { productId: string; makerId: string }) {
  const v = useViewer();
  const skip = !v.ready || v.id === makerId;
  useEffect(() => {
    if (skip) return;
    const body = new Blob([JSON.stringify({ view: productId })], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/track", body)) fetch("/api/track", { method: "POST", body, keepalive: true }).catch(() => {});
  }, [productId, skip]);
  return null;
}

/**
 * Premium "Visit": a direct, crawlable link to the maker's site (the paid dofollow link). The click is counted
 * with a beacon to /go/<slug>, which works in every browser (Firefox turns <a ping> off) and needs no redirect.
 */
export function VisitLink({ href, countUrl, rel, className, children }: { href: string; countUrl?: string; rel: string; className?: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel={rel}
      className={className}
      onClick={countUrl ? () => { try { navigator.sendBeacon(countUrl); } catch { /* counting must never block the visit */ } } : undefined}
    >
      {children}
    </a>
  );
}
