"use server";

import { z } from "zod";
import { getUser } from "@/lib/auth";
import { createRazorpayOrder, verifyCheckoutSignature } from "@/lib/payments/razorpay";
import { CURRENCY } from "@/lib/pricing";
import { allowRequest } from "@/lib/rate-limit";
import { completeKitOrder, getKitOffer, isOpenFor } from "@/lib/seo-kit";
import { hasServerEnv, serverEnv } from "@/lib/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { toWebUrl } from "@/lib/tools/checks";

export type KitCheckout =
  | { ok: true; keyId: string; rzpOrderId: string; amount: number; currency: string; description: string; email: string }
  | { ok: false; error: string; login?: boolean; owned?: boolean };

const siteOf = (site: unknown) => {
  const page = typeof site === "string" && site.length <= 2000 ? toWebUrl(site) : null;
  const host = page?.hostname.replace(/^www\./, "");
  return page && host ? { page, host } : null;
};

/** Buy the SEO pass for one website: it opens every paid tool. The browser sends only the website; the price is read here. */
export async function startKitCheckout(site: unknown): Promise<KitCheckout> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Log in to continue.", login: true };
  if (!allowRequest(`kit:checkout:${user.id}`, 6, 60_000)) return { ok: false, error: "Too many attempts. Wait a minute." };
  // The kit is sold per website; the exact page is kept so the receipt opens what the buyer checked.
  const target = siteOf(site);
  if (!target) return { ok: false, error: "Enter a website address, like example.com." };
  if (!hasServerEnv("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "SUPABASE_SECRET_KEY")) return { ok: false, error: "Payments aren't configured yet. Please try again later." };

  const { page, host } = target;
  const admin = createAdminClient();
  let orderId: string | undefined;
  try {
    const offer = await getKitOffer();
    // Free again, part of their package, or bought in another tab: a reload shows everything, so nobody pays for nothing.
    if (!offer.tools.length || (await isOpenFor(user.id, host))) return { ok: false, error: "This is already open for you.", owned: true };

    const { data: order, error } = await admin.from("seo_kit_orders").insert({ user_id: user.id, host, page_url: page.toString().slice(0, 2000), amount_cents: offer.price, currency: CURRENCY }).select("id").single();
    if (error) throw error;
    orderId = order.id as string;
    const rzp = await createRazorpayOrder({ amount: offer.price, currency: CURRENCY, receipt: orderId, notes: { seo_kit_order_id: orderId } });
    // Without this link a payment could never be matched to the order, so don't open the payment window.
    const { error: linkError } = await admin.from("seo_kit_orders").update({ provider_order_id: rzp.id }).eq("id", orderId);
    if (linkError) throw linkError;
    return { ok: true, keyId: serverEnv("RAZORPAY_KEY_ID"), rzpOrderId: rzp.id, amount: rzp.amount, currency: rzp.currency, description: `SEO pass for ${host}`, email: user.email ?? "" };
  } catch (e) {
    console.error("[kit-checkout.start]", e);
    if (orderId) await admin.from("seo_kit_orders").update({ status: "failed" }).eq("id", orderId);
    return { ok: false, error: "Could not start checkout. Please retry in a minute." };
  }
}

const confirmSchema = z.object({
  razorpay_order_id: z.string().min(5).max(64),
  razorpay_payment_id: z.string().min(5).max(64),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
});

/** Browser callback after payment. The webhook does the same when the tab is closed. */
export async function confirmKitCheckout(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Session expired. Your payment is safe; log in again to open your report." };
  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid payment response." };
  const p = parsed.data;
  if (!verifyCheckoutSignature(p.razorpay_order_id, p.razorpay_payment_id, p.razorpay_signature)) return { ok: false, error: "Payment could not be verified." };
  const { data: order } = await createAdminClient().from("seo_kit_orders").select("id, user_id").eq("provider_order_id", p.razorpay_order_id).maybeSingle();
  if (!order || order.user_id !== user.id) return { ok: false, error: "Order not found." };
  try {
    await completeKitOrder(order.id, p.razorpay_payment_id);
    return { ok: true };
  } catch (e) {
    console.error("[kit-checkout.confirm]", e); // the webhook retries
    return { ok: false, error: "Your payment went through. Your report opens within a minute: reload this page." };
  }
}
