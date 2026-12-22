"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createRazorpayOrder, verifyCheckoutSignature } from "@/lib/payments/razorpay";
import { completePayment } from "@/lib/payments/fulfill";
import { hasServerEnv, serverEnv } from "@/lib/server-env";
import { CURRENCY, LIMITS, PLACEMENT_OF, adTotal } from "@/lib/pricing";
import { getPricingForCheckout } from "@/lib/plans";
import { currentWeek, isValidWeek } from "@/lib/weeks";

export type CheckoutSession =
  | { ok: true; keyId: string; rzpOrderId: string; amount: number; currency: string; description: string; email: string }
  | { ok: false; error: string; login?: boolean };

const schema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("premium"), productId: z.uuid() }),
  z.object({
    kind: z.enum(["ad_feed", "ad_sidebar"]),
    productId: z.uuid(),
    weeks: z.array(z.string().refine(isValidWeek)).min(1).max(LIMITS.maxWeeks),
  }),
]);

const ERRORS: Record<string, string> = {
  not_owner: "Pick one of your approved products.",
  already_premium: "This product is already Premium.",
  needs_plan: "Ads are for live products. Choose a launch plan for this product first.",
  week_taken: "One of those weeks was just booked by someone else. Pick another week.",
};

/** Price is read fresh from the plans table on the server; the browser only sends what to buy. */
export async function startCheckout(input: unknown): Promise<CheckoutSession> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Log in to continue.", login: true };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid selection." };
  const req = parsed.data;
  if (!hasServerEnv("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "SUPABASE_SECRET_KEY")) {
    return { ok: false, error: "Payments aren't configured yet. Please try again later." };
  }

  let pricing;
  try {
    pricing = await getPricingForCheckout();
  } catch (e) {
    console.error("[checkout.pricing]", e);
    return { ok: false, error: "Could not start checkout. Please retry." };
  }

  let amount: number;
  let weeks: string[] = [];
  let description: string;
  if (req.kind === "premium") {
    if (!pricing.premium.active) return { ok: false, error: "Premium is paused right now. Please check back soon." };
    amount = pricing.premium.price;
    description = pricing.premium.name;
  } else {
    const plan = pricing.ads[PLACEMENT_OF[req.kind]];
    if (!plan.active) return { ok: false, error: `${plan.name} bookings are paused right now.` };
    weeks = [...new Set(req.weeks)].sort();
    if (weeks.length > plan.maxWeeks) return { ok: false, error: `You can book up to ${plan.maxWeeks} weeks at a time.` };
    // The current week has already started: selling all 7 days of it would overcharge (bug #46).
    if (weeks[0] <= currentWeek()) return { ok: false, error: "Ads start on a Monday. Pick next week or later." };
    amount = adTotal(plan, weeks.length);
    description = `${plan.name} · ${weeks.length} week${weeks.length > 1 ? "s" : ""}`;
  }

  const admin = createAdminClient();
  const { data: paymentId, error } = await admin.rpc("create_payment", {
    p_user_id: user.id,
    p_product_id: req.productId,
    p_kind: req.kind,
    p_weeks: weeks,
    p_amount: amount,
    p_currency: CURRENCY,
  });
  if (error || !paymentId) {
    const key = Object.keys(ERRORS).find((k) => error?.message.includes(k));
    if (!key) console.error("[checkout.create]", error?.message);
    return { ok: false, error: key ? ERRORS[key] : "Could not start checkout. Please retry." };
  }

  try {
    const rzp = await createRazorpayOrder({ amount, currency: CURRENCY, receipt: paymentId as string, notes: { payment_id: paymentId as string } });
    await admin.from("payments").update({ provider: "razorpay", provider_order_id: rzp.id }).eq("id", paymentId);
    return { ok: true, keyId: serverEnv("RAZORPAY_KEY_ID"), rzpOrderId: rzp.id, amount: rzp.amount, currency: rzp.currency, description, email: user.email ?? "" };
  } catch (e) {
    console.error("[checkout.rzp]", e);
    await admin.from("ad_slots").delete().eq("payment_id", paymentId).eq("status", "reserved");
    await admin.from("payments").update({ status: "failed" }).eq("id", paymentId);
    return { ok: false, error: "Payment provider unavailable. Please retry in a minute." };
  }
}

const confirmSchema = z.object({
  razorpay_order_id: z.string().min(5).max(64),
  razorpay_payment_id: z.string().min(5).max(64),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
});

export async function confirmCheckout(input: unknown): Promise<{ ok: boolean; slug?: string; error?: string }> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Session expired. Your payment is safe; it will apply within a minute." };
  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid payment response." };
  const p = parsed.data;
  if (!verifyCheckoutSignature(p.razorpay_order_id, p.razorpay_payment_id, p.razorpay_signature)) {
    return { ok: false, error: "Payment could not be verified." };
  }
  const admin = createAdminClient();
  const { data: pay } = await admin
    .from("payments")
    .select("id, user_id, product:products(slug)")
    .eq("provider_order_id", p.razorpay_order_id)
    .maybeSingle();
  if (!pay || pay.user_id !== user.id) return { ok: false, error: "Payment not found." };
  try {
    await completePayment(pay.id, p.razorpay_payment_id);
  } catch (e) {
    console.error("[checkout.confirm]", e); // the webhook retries
  }
  const slug = (pay.product as unknown as { slug: string } | null)?.slug;
  revalidatePath("/", "layout");
  return { ok: true, slug };
}
