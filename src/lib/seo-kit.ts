import "server-only";
import { createHmac } from "node:crypto";
import { getUser, type AuthUser } from "@/lib/auth";
import { formatMoney } from "@/lib/format";
import { alertAdmin, notifyUser } from "@/lib/notify";
import { serverEnv } from "@/lib/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { publicDb } from "@/lib/supabase/public";
import { siteKey } from "@/lib/duplicate-product";
import type { BattleReport, Closed } from "@/lib/tools/checks";
import { hideFixes, lockBattle, type LockedFor } from "@/lib/tools/locks";
import { isLocked, isPaidTool, type PaidTool } from "@/lib/tools/paid";

/**
 * The lock on the SEO tools: which ones are paid and who has access. A free tool shows its full report to anyone
 * who is logged in. A paid tool opens for the website of your own live Premium product, or with one payment (an "SEO
 * pass") for any other website. Everyone else sees a preview, of one website a month. The browser never decides
 * anything here: it gets what it may see.
 */

export type KitOffer = { tools: PaidTool[]; price: number; /** False until migration 0043 has run. */ ready: boolean; /** Previews are limited to one website a month. Undefined until migration 0044 has run. */ monthly?: boolean };

/**
 * Read fresh each time: it decides what is given away and what is charged. Before the migrations everything is
 * free; any other failure throws, so a hiccup neither opens a paid tool nor charges a wrong price.
 */
export async function getKitOffer(): Promise<KitOffer> {
  const { data, error } = await publicDb.from("site_settings").select("*").maybeSingle(); // "*": works before and after 0042 and 0043
  if (error && error.code !== "42P01" && error.code !== "PGRST205") throw new Error(`seo kit offer: ${error.code} ${error.message}`);
  const ready = Array.isArray(data?.paid_tools) && typeof data?.seo_kit_price_cents === "number";
  if (!ready) return { tools: data?.seo_kit_paid === true ? ["seo-growth-kit"] : [], price: (data?.seo_kit_price_cents as number | undefined) ?? 0, ready: false };
  return { tools: (data.paid_tools as unknown[]).filter(isPaidTool), price: data.seo_kit_price_cents as number, ready, monthly: data.free_monthly_report as boolean | undefined };
}

/** Did this person buy the kit for this website? Read with their own session, so RLS applies too. */
export async function ownsKit(userId: string, host: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("seo_kit_orders").select("id").eq("user_id", userId).eq("host", host).eq("status", "paid").limit(1);
  if (error) throw new Error(`seo kit access: ${error.code} ${error.message}`);
  return data.length > 0;
}

/** Is this the website of a live Premium product of theirs? A listing on a shared site (github.com/me/app) doesn't open that whole site. */
async function hasPackage(userId: string, host: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").select("website_url").eq("maker_id", userId).eq("status", "approved").eq("is_premium", true).limit(200);
  if (error) throw new Error(`seo package access: ${error.code} ${error.message}`);
  return data.some((p) => siteKey(p.website_url as string) === host);
}

/** Every paid tool is open to them for this website. */
export async function isOpenFor(userId: string, host: string): Promise<boolean> {
  return (await Promise.all([ownsKit(userId, host), hasPackage(userId, host)])).some(Boolean);
}

/** Thrown instead of a report when this visitor may not see any part of it. */
export class ClosedError extends Error {
  constructor(readonly closed: Closed) {
    super(closed.used ? `You have used this month's free preview for ${closed.used.host}.` : "Log in to see your free preview.");
  }
}

/**
 * The same person after deleting their account and signing up again, or with "me+2@": one key per mailbox.
 * Keyed, so the table never shows an address and nobody can test one against it.
 */
function mailboxKey({ id, email }: AuthUser): string {
  const [name, domain] = (email ?? "").toLowerCase().split("@");
  const gmail = domain === "gmail.com" || domain === "googlemail.com";
  const box = name && domain ? `${gmail ? name.split("+")[0].replaceAll(".", "") : name.split("+")[0]}@${gmail ? "gmail.com" : domain}` : id;
  return createHmac("sha256", serverEnv("SUPABASE_SECRET_KEY")).update(`free-report:${box}`).digest("hex");
}

/**
 * Spend this month's preview on a website, or find it already spent on this one. Returns the other website when it
 * is used up. The database allows one row per member and month, however many requests come in at once.
 */
async function takeTurn(user: AuthUser, host: string): Promise<{ host: string; next: string } | null> {
  const now = new Date();
  const [y, m] = [now.getUTCFullYear(), now.getUTCMonth()]; // months are in UTC, as in the database
  const month = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const key = mailboxKey(user);
  const db = createAdminClient();
  const read = async () => {
    const { data, error } = await db.from("free_reports").select("host").eq("month", month).or(`user_id.eq.${user.id},email_key.eq.${key}`).limit(4);
    if (error) throw new Error(`monthly preview: ${error.code} ${error.message}`);
    return data as { host: string }[];
  };
  let rows = await read();
  if (!rows.length) {
    const { error } = await db.from("free_reports").insert({ user_id: user.id, email_key: key, month, host });
    if (!error) return null;
    if (error.code !== "23505") throw new Error(`monthly preview: ${error.code} ${error.message}`);
    rows = await read(); // another tab was first, perhaps for the same website
    if (!rows.length) throw new Error("monthly preview: taken, but not found");
  }
  return rows.some((r) => r.host === host) ? null : { host: rows[0].host, next: new Date(Date.UTC(y, m + 1, 1)).toISOString() };
}

/** Undefined: open. Otherwise what the lock says. Throws ClosedError when there is nothing to show. */
async function lockFor(paid: boolean, offer: KitOffer, host: string, site: string): Promise<LockedFor | undefined> {
  const user = await getUser();
  if (!paid) return user ? undefined : { price: 0, login: true };
  const { price, monthly } = offer;
  // Without an account nobody can count to one, so the preview needs a login while it is limited.
  if (!user) {
    if (monthly) throw new ClosedError({ price, site });
    return { price };
  }
  if (await isOpenFor(user.id, host)) return undefined;
  if (!monthly) return { price };
  const used = await takeTurn(user, host);
  if (used) throw new ClosedError({ price, site, used });
  return { price, monthly: true };
}

/** Before a slow check: a visitor who would get nothing is told so at once, and we don't open 60 pages for it. */
export async function requireTurn(tool: PaidTool | PaidTool[], site: string): Promise<void> {
  const [offer, user] = await Promise.all([getKitOffer(), getUser()]);
  if (!user && offer.monthly && anyLocked(offer, tool)) throw new ClosedError({ price: offer.price, site });
}

const anyLocked = (offer: KitOffer, tool: PaidTool | PaidTool[]) => [tool].flat().some((t) => isLocked(offer.tools, t));

/** Pass a finished report through the lock of its tool, or of several: then each of them must be open. `host` must come from what we loaded, never from the visitor. */
export async function gate<R extends object>(tool: PaidTool | PaidTool[], host: string, report: R, lock: (report: R, how: LockedFor) => R): Promise<R> {
  const offer = await getKitOffer();
  // Where the check ended up, not what was typed: that is the website a payment has to be for.
  const { checked, url } = report as { checked?: string; url?: string };
  const how = await lockFor(anyLocked(offer, tool), offer, host, checked ?? url ?? host);
  return how ? lock(report, how) : report;
}

/** The battle shows results of the AI SEO kit, so it also answers to that tool's lock. Access is about your own website. */
export async function gateBattle(report: BattleReport): Promise<BattleReport> {
  const offer = await getKitOffer();
  const paid = isLocked(offer.tools, "ai-website-battle");
  const how = await lockFor(paid, offer, report.you.host, report.you.checked);
  if (how) return lockBattle(report, how);
  if (paid || !isLocked(offer.tools, "ai-seo-kit")) return report;
  const user = await getUser();
  return user && (await isOpenFor(user.id, report.you.host)) ? report : hideFixes(report);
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
