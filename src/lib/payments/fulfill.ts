import "server-only";
import { revalidateTag } from "next/cache";
import { TAGS } from "@/lib/cache-tags";
import { createAdminClient } from "@/lib/supabase/admin";
import { alertAdmin, notifyUser } from "@/lib/notify";
import { htmlNote } from "@/lib/mailer";
import { formatMoney } from "@/lib/format";
import { weekLabel } from "@/lib/weeks";

type Admin = ReturnType<typeof createAdminClient>;

export async function getUserEmail(admin: Admin, userId: string): Promise<string | null> {
  const { data } = await admin.auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

const KIND_LABEL: Record<string, string> = { premium: "Premium launch", ad_feed: "Feed ad", ad_sidebar: "Sidebar ad" };

/**
 * Mark a payment paid and apply it (Premium badge / ad weeks). Idempotent, so the browser
 * callback and the Razorpay webhook can both call it. Emails go out once.
 */
export async function completePayment(paymentId: string, providerPaymentId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data: flipped, error } = await admin.rpc("activate_payment", {
    p_payment_id: paymentId,
    p_provider: "razorpay",
    p_provider_ref: providerPaymentId,
  });
  if (error) throw error;
  if (flipped) {
    // Works from both the checkout action and the webhook route: new ads / Premium ordering show up now.
    revalidateTag(TAGS.ads, { expire: 0 });
    revalidateTag(TAGS.board, { expire: 0 });
    await notify(admin, paymentId);
  }
  return Boolean(flipped);
}

async function notify(admin: Admin, paymentId: string) {
  const { data: p } = await admin
    .from("payments")
    .update({ emailed_at: new Date().toISOString() })
    .eq("id", paymentId)
    .is("emailed_at", null)
    .select("id, user_id, kind, weeks, amount_cents, currency, needs_attention, product:products(name, slug)")
    .maybeSingle();
  if (!p) return;
  const product = p.product as unknown as { name: string; slug: string };
  const label = KIND_LABEL[p.kind] ?? p.kind;
  const weeks = (p.weeks as string[]).map((w) => weekLabel(w)).join(", ");
  const price = formatMoney(p.amount_cents, p.currency);

  const attention = p.needs_attention
    ? htmlNote(
        "Heads-up:",
        p.kind === "premium"
          ? "this product already had Premium when your payment went through. Our team will contact you within 1 business day to refund it."
          : "one of your weeks was taken while your payment was processing. Our team will contact you within 1 business day to move it or refund it.",
      )
    : "";
  const vars = { PRODUCT: product.name, PRICE: price, PAYMENT_ID: p.id, PRODUCT_URL: `/p/${product.slug}`, ATTENTION_HTML: attention, AD_LABEL: label, WEEKS: weeks };
  await notifyUser(
    p.user_id,
    {
      kind: "payment",
      title: p.kind === "premium" ? `${product.name} is now Premium` : `Your ${label.toLowerCase()} is booked`,
      body: p.kind === "premium" ? "Verified badge and priority placement are live." : `Runs in ${weeks}.`,
      link: `/p/${product.slug}`,
    },
    { template: p.kind === "premium" ? "receipt-premium" : "receipt-ad", vars, key: `receipt-${p.id}` },
  );
  if (p.needs_attention) {
    alertAdmin("admin-payment-attention", { ...vars, PAYMENTS_URL: "/admin/payments" }, `attention-${p.id}`);
  }
}
