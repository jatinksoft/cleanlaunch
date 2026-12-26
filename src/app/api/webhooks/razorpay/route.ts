import { verifyWebhookSignature } from "@/lib/payments/razorpay";
import { completePayment } from "@/lib/payments/fulfill";
import { completeDirectoryOrder } from "@/lib/directory-service-data";
import { completeKitOrder } from "@/lib/seo-kit";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * A failed read or write must not look like "nothing to do": throwing answers 500, and Razorpay sends the
 * event again. "No such table" only means that migration hasn't run.
 */
function retryOnError(error: { code: string } | null) {
  if (error && error.code !== "42P01" && error.code !== "PGRST205") throw error;
}

/**
 * Razorpay webhook: source of truth for payments (works even if the buyer closed the tab).
 * Events: payment.captured, order.paid, refund.processed. All handlers are idempotent.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!signature || !verifyWebhookSignature(raw, signature)) return new Response("invalid signature", { status: 400 });

  let event: { event: string; payload: { payment?: { entity: { id: string; order_id: string } }; refund?: { entity: { payment_id: string } } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }

  const admin = createAdminClient();
  try {
    if (event.event === "payment.captured" || event.event === "order.paid") {
      const payment = event.payload.payment?.entity;
      if (payment?.order_id) {
        const find = async (table: "payments" | "directory_orders" | "seo_kit_orders") => {
          const { data, error } = await admin.from(table).select("id").eq("provider_order_id", payment.order_id).maybeSingle();
          retryOnError(error);
          return data?.id as string | undefined;
        };
        // Premium and ads, then "we submit for you" (0026), then the SEO growth kit (0042).
        const paymentId = await find("payments");
        if (paymentId) await completePayment(paymentId, payment.id);
        else {
          const orderId = await find("directory_orders");
          if (orderId) await completeDirectoryOrder(orderId, payment.id);
          else {
            const kitId = await find("seo_kit_orders");
            if (kitId) await completeKitOrder(kitId, payment.id);
          }
        }
      }
    } else if (event.event === "refund.processed") {
      const paymentId = event.payload.refund?.entity.payment_id;
      if (paymentId) {
        const { data: pay, error: payError } = await admin.from("payments").update({ status: "refunded" })
          .eq("provider_ref", paymentId).eq("status", "paid").select("id, kind, product_id").maybeSingle();
        retryOnError(payError);
        // Refunded = take back what was bought (Premium badge or the booked ad weeks).
        if (pay?.kind === "premium") retryOnError((await admin.from("products").update({ is_premium: false, premium_since: null }).eq("id", pay.product_id)).error);
        else if (pay) retryOnError((await admin.from("ad_slots").delete().eq("payment_id", pay.id)).error);
        else {
          const done = await Promise.all([
            admin.from("directory_orders").update({ status: "refunded" }).eq("provider_ref", paymentId).neq("status", "refunded"),
            admin.from("seo_kit_orders").update({ status: "refunded", needs_attention: false }).eq("provider_ref", paymentId).neq("status", "refunded"),
          ]);
          for (const { error } of done) retryOnError(error);
        }
      }
    }
  } catch (e) {
    console.error("[webhook.razorpay]", event.event, e);
    return new Response("retry", { status: 500 });
  }
  return new Response("ok");
}
