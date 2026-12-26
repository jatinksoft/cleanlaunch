import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ProductStatus } from "@/lib/types";

/** Limits enforced by the database (migration 0014) and the media upload, shown as usage meters. */
export const LIMITS = { inReview: 3, perDay: 5, screenshots: 6 } as const;

export type BillingProduct = {
  id: string;
  slug: string;
  name: string;
  logo_url: string | null;
  status: ProductStatus;
  is_premium: boolean;
  created_at: string;
  screenshots: number;
};
export type BillingPayment = {
  id: string;
  kind: "premium" | "ad_feed" | "ad_sidebar" | "directory" | "seo_kit";
  /** Directory orders: the package name. SEO kits: the website. */
  label?: string;
  weeks: string[];
  amount_cents: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "refunded";
  paid_at: string | null;
  created_at: string;
  product: { name: string; slug: string } | null;
};
export type BillingAd = {
  id: string;
  placement: "feed" | "sidebar";
  iso_week: string;
  status: "reserved" | "active";
  product: { name: string; slug: string } | null;
};

/**
 * Everything the "Plan & billing" page needs, in one parallel round trip.
 * RLS scopes every query to the signed-in maker (payments: own rows; products: own rows).
 */
export async function getBillingOverview(userId: string) {
  const supabase = await createClient();
  const [products, payments, ads, orders, kits] = await Promise.all([
    supabase
      .from("products")
      .select("id, slug, name, logo_url, status, is_premium, created_at, media:product_media(count)")
      .eq("maker_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("payments")
      .select("id, kind, weeks, amount_cents, currency, status, paid_at, created_at, product:products(name, slug)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("ad_slots")
      .select("id, placement, iso_week, status, product:products!inner(name, slug, maker_id)")
      .eq("product.maker_id", userId)
      .order("iso_week", { ascending: false })
      .limit(50),
    // "We submit for you" orders are paid through their own table (0026).
    supabase
      .from("directory_orders")
      .select("id, plan_name, amount_cents, currency, status, paid_at, created_at, product_name")
      .eq("user_id", userId)
      .not("status", "in", "(pending,failed)")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase // SEO growth kit (0042)
      .from("seo_kit_orders")
      .select("id, host, amount_cents, currency, status, paid_at, created_at")
      .eq("user_id", userId)
      .in("status", ["paid", "refunded"])
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  for (const [name, res] of [["products", products], ["payments", payments], ["ads", ads]] as const) {
    if (res.error) console.error(`[billing:${name}]`, res.error.message);
  }
  type Raw = Omit<BillingProduct, "screenshots" | "is_premium"> & { is_premium?: boolean; media?: { count: number }[] };
  const now = Date.now();
  type Order = { id: string; plan_name: string; amount_cents: number; currency: string; status: string; paid_at: string | null; created_at: string; product_name: string };
  const orderRows: BillingPayment[] = ((orders.error ? [] : orders.data ?? []) as Order[]).map((o) => ({
    id: o.id, kind: "directory", label: o.plan_name, weeks: [], amount_cents: o.amount_cents, currency: o.currency,
    status: o.status === "refunded" ? "refunded" : "paid", paid_at: o.paid_at, created_at: o.created_at, product: { name: o.product_name, slug: "" },
  }));
  type KitOrder = Pick<BillingPayment, "id" | "amount_cents" | "currency" | "status" | "paid_at" | "created_at"> & { host: string };
  const kitRows: BillingPayment[] = ((kits.error ? [] : kits.data ?? []) as KitOrder[]).map(({ host, ...k }) => ({ ...k, kind: "seo_kit", label: host, weeks: [], product: { name: host, slug: "" } }));
  const allPayments = [...((payments.data ?? []) as unknown as BillingPayment[]), ...orderRows, ...kitRows]
    .sort((a, b) => (b.paid_at ?? b.created_at).localeCompare(a.paid_at ?? a.created_at));
  const allProducts = (products.data ?? []) as unknown as Raw[];
  return {
    /** Products created in the last 24 hours (daily submission limit). */
    submittedToday: allProducts.filter((p) => now - Date.parse(p.created_at) < 86_400_000).length,
    /** Abandoned checkouts (pending for over an hour) are dropped; recent ones show as "Processing". */
    history: allPayments.filter((p) => p.status !== "pending" || now - Date.parse(p.created_at) < 3_600_000),
    products: allProducts.map(({ media, ...p }) => ({
      ...p,
      is_premium: !!p.is_premium,
      screenshots: media?.[0]?.count ?? 0,
    })) as BillingProduct[],
    payments: allPayments,
    ads: (ads.data ?? []) as unknown as BillingAd[],
  };
}
