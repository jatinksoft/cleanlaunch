/**
 * Pricing model shared by server and browser (pure: no I/O, safe to import in client components).
 * Live prices are stored in the `plans` table and edited at /admin/pricing; read them with
 * getPricing() from "@/lib/plans". DEFAULT_PRICING is only a fallback while migration 0015
 * hasn't been applied, so the site never renders without prices.
 * Amounts are in the smallest currency unit (paise for INR). Razorpay charges exactly these.
 */
export const CURRENCY = "INR";

/** How an admin-assigned package was paid (payments.method, migration 0023). */
export const PAY_METHODS = { free: "Free", cash: "Cash", upi: "UPI", bank: "Bank transfer", other: "Other" } as const;
export type PayMethod = keyof typeof PAY_METHODS;
/** Largest offline amount an admin can record: ₹10,00,000 (paise). */
export const MAX_OFFLINE_AMOUNT = 100_000_000;

export type AdPlacement = "feed" | "sidebar";
export type PlanKind = "premium" | "ad_feed" | "ad_sidebar";

export type Plan = {
  kind: PlanKind;
  name: string;
  blurb: string;
  price: number; // paise; per week for ads
  perks: string[];
  active: boolean;
};

export type AdPlan = Plan & {
  kind: "ad_feed" | "ad_sidebar";
  maxWeeks: number;
  bundle: { minWeeks: number; percentOff: number };
};

export type Pricing = { premium: Plan; ads: Record<AdPlacement, AdPlan> };

export const AD_PLACEMENTS: readonly AdPlacement[] = ["feed", "sidebar"];
export const PLACEMENT_OF: Record<AdPlan["kind"], AdPlacement> = { ad_feed: "feed", ad_sidebar: "sidebar" };
export const KIND_OF: Record<AdPlacement, AdPlan["kind"]> = { feed: "ad_feed", sidebar: "ad_sidebar" };

/** Hard limits mirrored from the DB check constraints (migration 0015). */
export const LIMITS = {
  minPrice: 100, // ₹1, Razorpay's minimum
  maxPrice: 10_000_000, // ₹1,00,000
  maxWeeks: 6, // payments.weeks cardinality
  maxPercentOff: 50,
  maxPerks: 8,
  perkLength: 120,
} as const;

export const DEFAULT_PRICING: Pricing = {
  premium: {
    kind: "premium",
    name: "Premium",
    blurb: "Verified badge, priority placement, dofollow link.",
    price: 199_900,
    active: true,
    perks: [
      "Verified badge on the feed and product page",
      "Priority placement above free listings in your launch week",
      "Dofollow link to your website (free listings are nofollow)",
      "Featured spot on the homepage during launch week",
    ],
  },
  ads: {
    feed: {
      kind: "ad_feed",
      name: "Feed ad",
      blurb: "Exclusive sponsored card inside the homepage launch board.",
      price: 99_900,
      active: true,
      perks: ["1 advertiser per week: no competitors beside you", "Shown after the top 3 launches", "Dofollow link"],
      maxWeeks: 6,
      bundle: { minWeeks: 4, percentOff: 20 },
    },
    sidebar: {
      kind: "ad_sidebar",
      name: "Sidebar ad",
      blurb: "Promoted card in the right sidebar on every launch & product page.",
      price: 149_900,
      active: true,
      perks: ["Sitewide: home, launches and every product page", "1 advertiser per week", "Dofollow link"],
      maxWeeks: 6,
      bundle: { minWeeks: 4, percentOff: 20 },
    },
  },
};

/** Total for an ad booking. Integer maths so browser and server always agree to the paisa. */
export function adTotal(plan: AdPlan, weeks: number): number {
  const base = plan.price * weeks;
  const { minWeeks, percentOff } = plan.bundle;
  // Discounted totals round to whole rupees: "₹3,197", never "₹3,196.80" (bug #46).
  return percentOff > 0 && weeks >= minWeeks ? Math.round((base * (100 - percentOff)) / 10000) * 100 : base;
}

/** True when the plan offers a reachable multi-week discount. */
export function hasBundle(plan: AdPlan): boolean {
  return plan.bundle.percentOff > 0 && plan.bundle.minWeeks <= plan.maxWeeks;
}
