"use client";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open(): void; on(event: string, cb: (r: { error?: { description?: string } }) => void): void };
declare global {
  interface Window { Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance }
}

/** Loads Razorpay Checkout only when the user actually pays (never on page load). */
function loadScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export async function openRazorpay(
  session: { keyId: string; rzpOrderId: string; amount: number; currency: string; description: string; email: string },
  handlers: { onSuccess: (r: RazorpayResponse) => void; onDismiss: () => void; onFail: (msg: string) => void },
) {
  if (!(await loadScript()) || !window.Razorpay) {
    return handlers.onFail("Couldn't load the payment window. Check your connection or disable blockers and retry.");
  }
  const rzp = new window.Razorpay({
    key: session.keyId,
    order_id: session.rzpOrderId,
    amount: session.amount,
    currency: session.currency,
    name: "CleanLaunch",
    description: session.description.slice(0, 250),
    prefill: { email: session.email },
    theme: { color: "#5b3df5" },
    modal: { ondismiss: handlers.onDismiss, confirm_close: true },
    handler: handlers.onSuccess,
  });
  rzp.on("payment.failed", (r) => handlers.onFail(r.error?.description ?? "Payment failed. No money was taken."));
  rzp.open();
}
