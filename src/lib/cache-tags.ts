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

/** Background-refresh safety nets live in next.config.ts cacheLife profiles: board (1 min), catalog (5 min); pricing and settings use "hours". */

/** Per-product tag for the cached public product detail. Use revalidateProduct() in server actions. */
export const productTag = (slug: string) => `product:${slug}`;

/** Per-user tag for a public profile page (their recent comments). */
export const userTag = (id: string) => `user:${id}`;
