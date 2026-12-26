import "server-only";
import { getUser } from "@/lib/auth";
import { formatMoney } from "@/lib/format";
import { alertAdmin, notifyUser } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { publicDb } from "@/lib/supabase/public";
import type { PackReport } from "@/lib/tools/checks";

/** The SEO growth kit as something we can sell: the switch, who has access, and what a locked kit still shows. */

export type KitOffer = { paid: boolean; price: number; /** False until migration 0042 has run. */ ready: boolean };

/**
 * Read fresh each time: it decides what is given away and what is charged. Before the migration the kit is
 * free; any other failure throws, so a hiccup neither opens a paid kit nor charges a wrong price.
 */
export async function getKitOffer(): Promise<KitOffer> {
  const { data, error } = await publicDb.from("site_settings").select("seo_kit_paid, seo_kit_price_cents").maybeSingle();
  if (error && !["42703", "42P01", "PGRST204", "PGRST205"].includes(error.code)) throw new Error(`seo kit offer: ${error.code} ${error.message}`);
  if (error || !data) return { paid: false, price: 0, ready: false };
  return { paid: data.seo_kit_paid === true, price: data.seo_kit_price_cents as number, ready: true };
}

/** Did this person buy the kit for this website? Read with their own session, so RLS applies too. */
export async function ownsKit(userId: string, host: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("seo_kit_orders").select("id").eq("user_id", userId).eq("host", host).eq("status", "paid").limit(1);
  if (error) throw new Error(`seo kit access: ${error.code} ${error.message}`);
  return data.length > 0;
}

const FREE_POINTS = 5;

/** While the kit is paid, everyone else gets the score, the first fixes and the file names, never the contents. */
export async function gateKit(report: PackReport): Promise<{ report: PackReport; shared: boolean }> {
  const offer = await getKitOffer();
  if (!offer.paid) return { report, shared: true };
  const user = await getUser();
  if (user && (await ownsKit(user.id, report.host))) return { report, shared: false };
  return {
    report: { ...report, points: report.points.slice(0, FREE_POINTS), files: report.files.map(({ name, where }) => ({ name, where })), price: offer.price },
    shared: false,
  };
}

type PaidOrder = { user_id: string | null; host: string; page_url: string; amount_cents: number; currency: string; needs_attention: boolean };

/**
 * Mark an order paid. The browser callback and the Razorpay webhook both call it; the database function
 * answers with a row only the first time, and flags a second payment for the same website in the same step.
 */
export async function completeKitOrder(orderId: string, providerRef: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("complete_seo_kit_order", { p_order_id: orderId, p_provider_ref: providerRef });
  if (error) throw error;
  const order = (data as PaidOrder[] | null)?.[0];
  if (!order) return false;
  const twice = order.needs_attention;

  const vars = { HOST: order.host, PRICE: formatMoney(order.amount_cents, order.currency), ORDER_ID: orderId, KIT_URL: `/tools/seo-growth-kit?q=${encodeURIComponent(order.page_url)}` };
  if (order.user_id) {
    await notifyUser(
      order.user_id,
      { kind: "payment", title: `Your SEO kit for ${order.host} is ready`, body: twice ? "You paid twice for this website. We'll refund one payment." : "Open it any time to get fresh files.", link: vars.KIT_URL },
      { template: "receipt-seo-kit", vars, key: `receipt-kit-${orderId}` },
    );
  }
  if (twice) alertAdmin("admin-payment-attention", { PRODUCT: order.host, PRICE: vars.PRICE, PAYMENT_ID: orderId, AD_LABEL: "SEO growth kit", WEEKS: "", PRODUCT_URL: vars.KIT_URL, ATTENTION_HTML: "", PAYMENTS_URL: "/admin/payments" }, `attention-kit-${orderId}`);
  return true;
}
