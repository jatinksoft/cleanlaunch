"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { AdPlacement } from "@/lib/pricing";

/** "Book" link for an ad placement that keeps a preselected ?product= (from a product page) in the URL. */
export function BookLink({ placement, className, children }: { placement: AdPlacement; className?: string; children: React.ReactNode }) {
  const product = useSearchParams().get("product");
  const qs = new URLSearchParams({ placement, ...(product ? { product } : {}) });
  return <Link href={`/pricing?${qs}#book`} className={className}>{children}</Link>;
}
