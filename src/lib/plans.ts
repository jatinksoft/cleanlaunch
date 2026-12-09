import "server-only";
import { unstable_cache } from "next/cache";
import { publicDb } from "@/lib/supabase/public";
import { TAGS, TTL } from "@/lib/cache-tags";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_PRICING, PLACEMENT_OF, type AdPlan, type Plan, type Pricing } from "@/lib/pricing";

/** Cache tag for every price read. Admin edits call updateTag(PRICING_TAG). */
export const PRICING_TAG = TAGS.pricing;

export type PlanRow = {
  kind: Plan["kind"];
  name: string;
  blurb: string;
  price_cents: number;
  perks: string[];
  is_active: boolean;
  max_weeks: number | null;
  bundle_min_weeks: number | null;
  bundle_percent_off: number | null;
  updated_at?: string;
};

export const PLAN_COLUMNS = "kind, name, blurb, price_cents, perks, is_active, max_weeks, bundle_min_weeks, bundle_percent_off, updated_at";

/** Map DB rows onto the defaults, so a missing row can never leave a plan undefined. */
export function toPricing(rows: PlanRow[]): Pricing {
  const pricing: Pricing = structuredClone(DEFAULT_PRICING);
  for (const r of rows) {
    const base: Plan = { kind: r.kind, name: r.name, blurb: r.blurb, price: r.price_cents, perks: r.perks ?? [], active: r.is_active };
    if (r.kind === "premium") {
      pricing.premium = base;
    } else {
      const fallback = DEFAULT_PRICING.ads[PLACEMENT_OF[r.kind]];
      pricing.ads[PLACEMENT_OF[r.kind]] = {
        ...base,
        kind: r.kind,
        maxWeeks: r.max_weeks ?? fallback.maxWeeks,
        bundle: { minWeeks: r.bundle_min_weeks ?? fallback.bundle.minWeeks, percentOff: r.bundle_percent_off ?? fallback.bundle.percentOff },
      } satisfies AdPlan;
    }
  }
  return pricing;
}

/**
 * Cached price list for rendering (home, sidebar on every page, pricing page).
 * - Cookie-less anon client: plans are public under RLS and the cache must not depend on the request.
 * - Tag-invalidated on admin save; the hourly revalidate is only a safety net.
 * - On any error, falls back to defaults so pages keep rendering. Checkout never uses this.
 */
export const getPricing = unstable_cache(
  async (): Promise<Pricing> => {
    const { data, error } = await publicDb.from("plans").select(PLAN_COLUMNS);
    if (error) {
      if (error.code !== "42P01" && error.code !== "PGRST205") console.error("[pricing.read]", error.code, error.message);
      return DEFAULT_PRICING;
    }
    return toPricing((data ?? []) as PlanRow[]);
  },
  ["pricing:v1"],
  { tags: [TAGS.pricing], revalidate: TTL.pricing },
);

/**
 * Uncached, authoritative read for checkout: the amount we charge comes from here.
 * Fails closed on real errors; only falls back to defaults if the table doesn't exist yet.
 */
export async function getPricingForCheckout(): Promise<Pricing> {
  const { data, error } = await createAdminClient().from("plans").select(PLAN_COLUMNS);
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return DEFAULT_PRICING;
    throw error;
  }
  return toPricing((data ?? []) as PlanRow[]);
}
