import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/server-env";

/** Minimal Razorpay REST client (no SDK dependency). Docs: https://razorpay.com/docs/api/ */
async function rzp<T>(path: string, body?: unknown): Promise<T> {
  const auth = Buffer.from(`${serverEnv("RAZORPAY_KEY_ID")}:${serverEnv("RAZORPAY_KEY_SECRET")}`).toString("base64");
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Razorpay ${path} ${res.status}: ${json?.error?.description ?? "unknown error"}`);
  return json as T;
}

export function createRazorpayOrder(input: { amount: number; currency: string; receipt: string; notes: Record<string, string> }) {
  return rzp<{ id: string; amount: number; currency: string }>("/orders", input);
}

function safeEqualHex(a: string, b: string) {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Signature from Checkout's success handler: HMAC_SHA256(order_id|payment_id, key_secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const expected = createHmac("sha256", serverEnv("RAZORPAY_KEY_SECRET")).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook secret). Must use the RAW body. */
export function verifyWebhookSignature(rawBody: string, signature: string) {
  const expected = createHmac("sha256", serverEnv("RAZORPAY_WEBHOOK_SECRET")).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}
