/**
 * Which directories a done-for-you order covers. One rule, used by the checkout preview (client)
 * and by the paid order's queue (server), so the maker pays for exactly the list they saw.
 * No imports: plain data in, plain data out.
 */

/** A live listing the maker already has. productId null = their own checklist on the directory board. */
export type LiveListing = { directory: string; productId: string | null };

/**
 * Directories already live for this order, so we don't redo them:
 *  - for a product: its own listings, plus board checklist listings when the maker has only that one product
 *    (then the checklist can only be about it);
 *  - for a site that isn't on Launchevo (no product): every live listing the maker has.
 */
export function alreadyLive(live: LiveListing[], productId: string | null, productCount: number): Set<string> {
  return new Set(
    live
      .filter((l) => (productId ? l.productId === productId || (l.productId === null && productCount <= 1) : true))
      .map((l) => l.directory),
  );
}

/** The first `count` directories in the admin's order that are neither skipped by the maker nor already live. */
export function queueDirectories<T extends string>(ordered: T[], skipped: Iterable<string>, live: Set<string>, count: number): T[] {
  const out = new Set(skipped);
  return ordered.filter((d) => !out.has(d) && !live.has(d)).slice(0, Math.max(0, count));
}
