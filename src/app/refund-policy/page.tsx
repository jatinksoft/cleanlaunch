import type { Metadata } from "next";
import Link from "next/link";
import { CompanyDetails } from "@/components/company-details";
import { InfoPage } from "@/components/info-page";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Refund and Cancellation Policy",
  description: "When a Launchevo payment can be cancelled or refunded, how to ask, and how long the money takes to reach you.",
  alternates: { canonical: "/refund-policy" },
  openGraph: pageOpenGraph("/refund-policy"),
};

// Keep in step with the refund answers on /pricing and /faq. Have it reviewed by a lawyer before relying on it.
export default function RefundPolicyPage() {
  return (
    <InfoPage
      kicker="Legal"
      title="Refund and Cancellation Policy"
      lead="Everything on Launchevo is a one-time payment. Nothing renews by itself, so there is no subscription to cancel."
      updated="29 December 2026"
      sections={[
        {
          id: "premium",
          title: "Premium listing",
          body: (
            <ul>
              <li>Full refund if we don&apos;t approve your listing and you ask within 7 days of paying.</li>
              <li>Once your listing is live with Premium, the payment is not refundable, because the badge, placement and link have been delivered.</li>
            </ul>
          ),
        },
        {
          id: "ads",
          title: "Ads",
          body: (
            <ul>
              <li>Before your booked week starts (Monday, 00:00 UTC): cancel for a full refund, or move it to a free week.</li>
              <li>After the week has started, that week is not refundable. Later weeks in the same booking still are.</li>
              <li>If your ad did not run because of a fault on our side, we refund the affected time or give you another week. You choose.</li>
            </ul>
          ),
        },
        {
          id: "directories",
          title: "Directory submission packages",
          body: (
            <ul>
              <li>Before we start the work: cancel for a full refund.</li>
              <li>After we start: we refund the part of the package we have not delivered.</li>
              <li>Directories decide for themselves what they publish. A directory saying no, or taking long to answer, is not a reason for a refund when we have submitted your product.</li>
            </ul>
          ),
        },
        {
          id: "seo",
          title: "SEO pass",
          body: (
            <ul>
              <li>The pass opens the paid tools for your website as soon as you pay, so it is not refundable just because you changed your mind.</li>
              <li>Full refund if the tools don&apos;t work for your website, you tell us within 7 days of paying, and we can&apos;t fix it.</li>
            </ul>
          ),
        },
        {
          id: "always",
          title: "Always refunded",
          body: (
            <ul>
              <li>You were charged twice for the same thing.</li>
              <li>You paid and we could not deliver what you bought.</li>
            </ul>
          ),
        },
        {
          id: "never",
          title: "Not refunded",
          body: <p>Listings, ads or accounts we removed for breaking our <Link href="/terms">terms</Link>, and results we never promised, such as a number of upvotes, visitors, sales or a search ranking.</p>,
        },
        {
          id: "how",
          title: "How to cancel or ask for a refund",
          body: (
            <ol>
              <li>Write to us at the email below with the subject &ldquo;Refund request&rdquo;.</li>
              <li>Add your account email, the receipt number from <Link href="/dashboard/billing">Billing</Link>, and the reason.</li>
              <li>We usually answer within one working day.</li>
            </ol>
          ),
        },
        {
          id: "time",
          title: "How long it takes",
          body: <p>Approved refunds are processed within 5 to 10 business days, through Razorpay, to the same card, UPI or bank account you paid with. Your bank may need a few more days to show it. If a payment failed but money left your account, your bank normally returns it by itself. Write to us if it doesn&apos;t.</p>,
        },
        {
          id: "disputes",
          title: "Payment disputes",
          body: <p>Please contact us before you open a dispute with your bank. We can usually solve it faster. This does not take away any right the law gives you.</p>,
        },
        { id: "contact", title: "Contact", body: <CompanyDetails /> },
      ]}
    />
  );
}
