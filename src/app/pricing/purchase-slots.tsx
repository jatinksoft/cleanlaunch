import { getUser } from "@/lib/auth";
import { getMyApprovedProducts } from "@/lib/promo";
import type { Pricing } from "@/lib/pricing";
import { Bone } from "@/components/skeleton";
import { PurchaseForm } from "./purchase-form";

type SP = Promise<Record<string, string | string[] | undefined>>;
type WeekOption = Awaited<ReturnType<typeof import("@/lib/promo").getAdWeekOptions>>[number];

/** The visitor's approved products (null = signed out). getUser is request-deduped with the header. */
async function myProducts() {
  const user = await getUser();
  return user ? getMyApprovedProducts(user.id) : null;
}

export async function PremiumPurchase({ pricing, searchParams }: { pricing: Pricing; searchParams: SP }) {
  const [sp, products] = await Promise.all([searchParams, myProducts()]);
  const initialProduct = typeof sp.product === "string" ? sp.product : undefined;
  return <PurchaseForm mode="premium" pricing={pricing} products={products} initialProduct={initialProduct} />;
}

export async function AdPurchase({ pricing, weeks, searchParams }: { pricing: Pricing; weeks: WeekOption[]; searchParams: SP }) {
  const [sp, products] = await Promise.all([searchParams, myProducts()]);
  const live = products?.filter((p) => p.status === "approved") ?? null; // ads need a live listing
  const initialProduct = typeof sp.product === "string" ? sp.product : undefined;
  const initialPlacement = sp.placement === "sidebar" ? "sidebar" : "feed";
  return <PurchaseForm key={initialPlacement} mode="ad" pricing={pricing} products={live} weeks={weeks} initialProduct={initialProduct} initialPlacement={initialPlacement} />;
}

/** Same footprint as the form, so nothing jumps when it streams in. */
export function PurchaseSkeleton({ tall = false }: { tall?: boolean }) {
  return <Bone h={tall ? 320 : 96} r={12} />;
}
