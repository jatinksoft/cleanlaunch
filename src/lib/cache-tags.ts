/**
 * Cache tags for shared (non-user) data. Writers invalidate the narrowest tag that covers the change:
 *   board   → launch boards, upcoming, launches lists      (upvotes, approvals)
 *   catalog → categories + counts, public stats            (approvals, new users; short TTL is fine)
 *   ads     → active sponsor slots                         (payments)
 *   pricing → plans table                                  (admin pricing edits)
 *   settings → site_settings (listing policy)              (admin settings edits)
 * Admin moderation calls revalidatePath("/", "layout"), which clears all of them.
 */
export const TAGS = { board: "board", catalog: "catalog", ads: "ads", pricing: "pricing", settings: "settings" } as const;

/** Seconds a cached entry may live before a background refresh (safety net on top of tags). */
export const TTL = { board: 60, catalog: 300, ads: 300, pricing: 3600, settings: 3600 } as const;

/** Per-product tag for the cached public product detail. Use revalidateProduct() in server actions. */
export const productTag = (slug: string) => `product:${slug}`;
