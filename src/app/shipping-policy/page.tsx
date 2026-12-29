import type { Metadata } from "next";
import Link from "next/link";
import { CompanyDetails } from "@/components/company-details";
import { InfoPage } from "@/components/info-page";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Shipping and Delivery Policy",
  description: "Launchevo sells digital services only. How and when each one is delivered after you pay, and what to do if it is late.",
  alternates: { canonical: "/shipping-policy" },
  openGraph: pageOpenGraph("/shipping-policy"),
};

export default function ShippingPolicyPage() {
  return (
    <InfoPage
      kicker="Legal"
      title="Shipping and Delivery Policy"
      lead="Launchevo sells digital services only. We never ship anything by post, so there are no shipping charges."
      updated="29 December 2026"
      sections={[
        {
          id: "when",
          title: "When you get what you paid for",
          body: (
            <ul>
              <li><strong>Premium listing:</strong> switched on right after payment, usually within a few minutes. It shows to visitors once your listing is approved and live.</li>
              <li><strong>Ads:</strong> your ad starts on the Monday of the week you booked (00:00 UTC, 5:30 AM IST) and runs until the end of Sunday.</li>
              <li><strong>Directory submission packages:</strong> done within the number of days shown on the package, counted from your payment. You can follow every submission in your <Link href="/dashboard">dashboard</Link>.</li>
              <li><strong>SEO pass:</strong> the paid tools open for your website right after payment, usually within a few minutes.</li>
            </ul>
          ),
        },
        {
          id: "how",
          title: "How it is delivered",
          body: <p>Everything is delivered online, in your Launchevo account. Your receipt is sent by email and stays in <Link href="/dashboard/billing">Billing</Link>.</p>,
        },
        {
          id: "late",
          title: "If something is late or missing",
          body: <p>If an instant service has not opened within 24 hours, or a package passes its date, write to us with your receipt number. We will deliver it or refund you, as the <Link href="/refund-policy">refund policy</Link> explains.</p>,
        },
        { id: "contact", title: "Contact", body: <CompanyDetails /> },
      ]}
    />
  );
}
