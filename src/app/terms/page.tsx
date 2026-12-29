import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/seo";
import Link from "next/link";
import { CompanyDetails } from "@/components/company-details";
import { InfoPage } from "@/components/info-page";
import { COMPANY } from "@/lib/company";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The rules for using Launchevo: accounts, listings, payments, content and liability.",
  alternates: { canonical: "/terms" },
  openGraph: pageOpenGraph("/terms"),
};

// Plain-language terms written from how the product works. Have them reviewed by a lawyer before relying on them.
export default function TermsPage() {
  return (
    <InfoPage
      kicker="Legal"
      title="Terms of Service"
      lead="The rules for using Launchevo, in plain language. By creating an account or using the site you agree to them."
      updated="29 December 2026"
      sections={[
        {
          id: "service",
          title: "The service",
          body: <p>Launchevo is run by {COMPANY.name}, India (&ldquo;we&rdquo;, &ldquo;us&rdquo;). It is a platform where makers launch software products on a weekly board, collect upvotes and reviews, and use growth services such as premium listings, ads and done-for-you directory submissions.</p>,
        },
        {
          id: "accounts",
          title: "Your account",
          body: (
            <ul>
              <li>You must be at least 18 years old, or use Launchevo with a parent or guardian who agrees to these terms.</li>
              <li>You must give accurate information and keep your login secure. You are responsible for what happens under your account.</li>
              <li>One person, one account. Accounts created to inflate upvotes or reviews will be removed.</li>
              <li>You can stop using Launchevo at any time. See the <Link href="/privacy">privacy policy</Link> to have your data deleted.</li>
            </ul>
          ),
        },
        {
          id: "listings",
          title: "Product listings",
          body: (
            <ul>
              <li>You may only list products you own or are authorised to represent.</li>
              <li>You are responsible for the accuracy of your listing, its links and any claims you make.</li>
              <li>You give us permission to show your product&apos;s name, logo, screenshots and description on Launchevo and in our newsletter and social posts about launches.</li>
              <li>We may review, edit for formatting, reject or remove listings that break these terms.</li>
            </ul>
          ),
        },
        {
          id: "conduct",
          title: "Fair play",
          body: (
            <>
              <p>Do not:</p>
              <ul>
                <li>buy, trade or automate upvotes or reviews, or ask others to do so;</li>
                <li>post spam, malware, misleading, illegal or harmful content;</li>
                <li>scrape the site, abuse the API or try to break its security;</li>
                <li>impersonate another person or company.</li>
              </ul>
              <p>We may remove content, reset votes or suspend accounts that do.</p>
            </>
          ),
        },
        {
          id: "payments",
          title: "Payments",
          body: (
            <ul>
              <li>Paid options (premium listings, ads, directory submission packages and the SEO pass, which opens our paid SEO tools for one website) are one-time payments at the price shown at checkout. While SEO tools are paid, each account may see a preview of one website a month for free, and a Premium listing includes the full reports for that product&apos;s own website while the listing is live. Listing and ad prices are on the <Link href="/pricing">pricing page</Link>.</li>
              <li>Payments are processed by Razorpay. We do not store card details.</li>
              <li>Paid placements are labelled as such. Paying does not guarantee upvotes, rankings, traffic or acceptance by third-party directories.</li>
              <li>How and when each service is delivered is in our <Link href="/shipping-policy">delivery policy</Link>. Cancellations and refunds follow our <Link href="/refund-policy">refund policy</Link>.</li>
            </ul>
          ),
        },
        {
          id: "content",
          title: "Content and intellectual property",
          body: <p>You keep ownership of everything you post. The Launchevo name, logo, design and code belong to us; please do not copy them. The embeddable &ldquo;Featured on Launchevo&rdquo; badge may be used to link to your listing.</p>,
        },
        {
          id: "liability",
          title: "Disclaimers and liability",
          body: (
            <>
              <p>Launchevo is provided &ldquo;as is&rdquo;. We work hard to keep it fast and available, but we cannot promise it will always be error-free. Products listed by makers are their own responsibility; we do not endorse them.</p>
              <p>To the extent the law allows, our total liability for any claim is limited to the amount you paid us in the 12 months before the claim.</p>
            </>
          ),
        },
        {
          id: "ending",
          title: "Ending your account",
          body: <p>You can delete your account at any time in <Link href="/settings">Settings</Link>. We may suspend or close an account that breaks these terms or harms other people using Launchevo.</p>,
        },
        {
          id: "law",
          title: "Governing law",
          body: <p>These terms follow the laws of India. Disputes go to the courts of {COMPANY.city}, {COMPANY.state}, India. Please write to us first; most problems can be solved without a court.</p>,
        },
        {
          id: "changes",
          title: "Changes to these terms",
          body: <p>We may update these terms as the product changes. The date at the top shows the latest version. Material changes will be announced on the site or by email.</p>,
        },
        {
          id: "contact",
          title: "Contact",
          body: <CompanyDetails />,
        },
      ]}
    />
  );
}
