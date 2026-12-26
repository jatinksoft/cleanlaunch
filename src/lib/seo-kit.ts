import "server-only";
import { getUser } from "@/lib/auth";
import { formatMoney } from "@/lib/format";
import { alertAdmin, notifyUser } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { publicDb } from "@/lib/supabase/public";
import type { BattleReport } from "@/lib/tools/checks";
import { hideFixes, lockBattle } from "@/lib/tools/locks";
import { isLocked, isPaidTool, type PaidTool } from "@/lib/tools/paid";

/**
 * Paid SEO tools: which ones are paid, who has access, and the lock itself. One payment (an "SEO pass") opens
 * every paid tool for one website. The browser never decides anything here: it gets what it may see.
 */

export type KitOffer = { tools: PaidTool[]; price: number; /** False until migration 0043 has run. */ ready: boolean };

/**
 * Read fresh each time: it decides what is given away and what is charged. Before the migrations everything is
 * free; any other failure throws, so a hiccup neither opens a paid tool nor charges a wrong price.
 */
export async function getKitOffer(): Promise<KitOffer> {
  const { data, error } = await publicDb.from("site_settings").select("*").maybeSingle(); // "*": works before and after 0042 and 0043
  if (error && error.code !== "42P01" && error.code !== "PGRST205") throw new Error(`seo kit offer: ${error.code} ${error.message}`);
  const ready = Array.isArray(data?.paid_tools) && typeof data?.seo_kit_price_cents === "number";
  if (!ready) return { tools: data?.seo_kit_paid === true ? ["seo-growth-kit"] : [], price: (data?.seo_kit_price_cents as number | undefined) ?? 0, ready: false };
  return { tools: (data.paid_tools as unknown[]).filter(isPaidTool), price: data.seo_kit_price_cents as number, ready };
}

/** Did this person buy the kit for this website? Read with their own session, so RLS applies too. */
export async function ownsKit(userId: string, host: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("seo_kit_orders").select("id").eq("user_id", userId).eq("host", host).eq("status", "paid").limit(1);
  if (error) throw new Error(`seo kit access: ${error.code} ${error.message}`);
  return data.length > 0;
}

/** `shared` = the same answer for everyone, so a shared cache may keep it. */
type Gated<R> = { report: R; shared: boolean };

async function hasAccess(host: string) {
  const user = await getUser();
  return !!user && (await ownsKit(user.id, host));
}

/** Pass a finished report through the lock of its tool. `host` must come from what we loaded, never from the visitor. */
export async function gate<R>(tool: PaidTool, host: string, report: R, lock: (report: R, price: number) => R): Promise<Gated<R>> {
  const offer = await getKitOffer();
  if (!isLocked(offer.tools, tool)) return { report, shared: true };
  return { report: (await hasAccess(host)) ? report : lock(report, offer.price), shared: false };
}

/** The battle shows results of the AI SEO kit, so it also answers to that tool's lock. Access is about your own website. */
export async function gateBattle(report: BattleReport): Promise<Gated<BattleReport>> {
  const offer = await getKitOffer();
  const battle = isLocked(offer.tools, "ai-website-battle");
  const fixes = isLocked(offer.tools, "ai-seo-kit");
  if (!battle && !fixes) return { report, shared: true };
  if (await hasAccess(report.you.host)) return { report, shared: false };
  return { report: battle ? lockBattle(report, offer.price) : hideFixes(report), shared: false };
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
      { kind: "payment", title: `Your SEO pass for ${order.host} is active`, body: twice ? "You paid twice for this website. We'll refund one payment." : "Every SEO tool is open for this website.", link: vars.KIT_URL },
      { template: "receipt-seo-kit", vars, key: `receipt-kit-${orderId}` },
    );
  }
  if (twice) alertAdmin("admin-payment-attention", { PRODUCT: order.host, PRICE: vars.PRICE, PAYMENT_ID: orderId, AD_LABEL: "SEO pass", WEEKS: "", PRODUCT_URL: vars.KIT_URL, ATTENTION_HTML: "", PAYMENTS_URL: "/admin/payments" }, `attention-kit-${orderId}`);
  return true;
}
