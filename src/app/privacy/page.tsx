import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/seo";
import Link from "next/link";
import { CompanyDetails } from "@/components/company-details";
import { InfoPage } from "@/components/info-page";
import { COMPANY } from "@/lib/company";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What data Launchevo collects, why, who processes it and how to have it deleted.",
  alternates: { canonical: "/privacy" },
  openGraph: pageOpenGraph("/privacy"),
};

// Written from what the code actually stores and which services it uses. Have it reviewed before relying on it.
export default function PrivacyPage() {
  return (
    <InfoPage
      kicker="Legal"
      title="Privacy Policy"
      lead="We collect only what we need to run Launchevo, we never sell your data, and you can ask us to delete it at any time."
      updated="29 December 2026"
      sections={[
        {
          id: "who",
          title: "Who is responsible",
          body: <p>Launchevo is run by {COMPANY.name}, India. We decide how and why your personal data is used, and you can reach us at the address at the end of this page.</p>,
        },
        {
          id: "collect",
          title: "What we collect",
          body: (
            <ul>
              <li><strong>Account:</strong> your email address, and your name and avatar if you sign in with Google or GitHub. Passwords are stored hashed by our authentication provider; we never see them.</li>
              <li><strong>Profile and products:</strong> what you choose to publish: username, bio, product names, descriptions, links, logos and screenshots.</li>
              <li><strong>Activity:</strong> your upvotes, reviews and comments, so the board works.</li>
              <li><strong>Payments:</strong> what you bought, the amount and the payment reference. Card details go straight to Razorpay and never reach us.</li>
              <li><strong>Usage:</strong> anonymous counts of product views and clicks, used to show makers how their listing performs.</li>
              <li><strong>Newsletter and waitlist:</strong> your email, if you subscribe or join.</li>
            </ul>
          ),
        },
        {
          id: "use",
          title: "How we use it",
          body: (
            <ul>
              <li>To run your account, show your products and count votes fairly.</li>
              <li>To send emails you expect: sign-in links, receipts, order updates and, if you subscribed, the newsletter.</li>
              <li>To prevent spam, vote manipulation and abuse.</li>
              <li>To improve the product using aggregated, non-identifying statistics.</li>
            </ul>
          ),
        },
        {
          id: "processors",
          title: "Who processes it",
          body: (
            <>
              <p>We use a small number of trusted services, each only for its job:</p>
              <ul>
                <li><strong>Supabase:</strong> database, authentication and file storage.</li>
                <li><strong>Vercel:</strong> hosting the website.</li>
                <li><strong>Razorpay:</strong> processing payments.</li>
                <li><strong>Resend:</strong> sending emails.</li>
                <li><strong>Google and GitHub:</strong> only if you choose to sign in with them.</li>
              </ul>
              <p>We do not sell or rent your personal data, and we do not use advertising trackers.</p>
            </>
          ),
        },
        {
          id: "cookies",
          title: "Cookies and local storage",
          body: <p>We use essential cookies to keep you signed in. Your browser also stores small preferences, such as light or dark theme and unsaved drafts of a product submission, the files you edit in the SEO dashboard, and the answers you add to the AI visibility checker (our server counts those when you use the tool, without storing them). If you run Google&apos;s speed test there, we send Google the address of the page you test. When you arrive from a tagged link or another website, a first-party cookie remembers that source for 30 days, and we save it with your account or waitlist entry if you join, so we know which links work. We do not use third-party advertising cookies.</p>,
        },
        {
          id: "public",
          title: "What is public",
          body: <p>Your username, profile, launched products, reviews and comments are public by design. Your email address and payments are never shown publicly.</p>,
        },
        {
          id: "retention",
          title: "How long we keep it",
          body: <p>We keep your data while your account is active. Payment records are kept as long as tax and accounting rules require. When you delete your account, we delete or anonymise the rest. If you used a free monthly report preview, a code made from your email address stays for up to two months, so it can be used only once a month. It can&apos;t be read as an address.</p>,
        },
        {
          id: "rights",
          title: "Your choices",
          body: (
            <ul>
              <li>Edit your profile and products any time from the <Link href="/dashboard">dashboard</Link>.</li>
              <li>Unsubscribe from any email with the link at its bottom.</li>
              <li>Ask for a copy of your data, or for a mistake in it to be corrected, from the <Link href="/contact">contact page</Link>.</li>
              <li>Delete your account yourself in <Link href="/settings">Settings</Link>, or ask us to do it.</li>
              <li>Object to a use of your data, or take back a permission you gave. If you live in the EU or UK, the GDPR gives you these rights; in India, the Digital Personal Data Protection Act does. We treat every request the same way, wherever you live.</li>
              <li>Not happy with our answer? You can complain to the data protection authority where you live.</li>
            </ul>
          ),
        },
        {
          id: "security",
          title: "How we protect it",
          body: <p>Connections are encrypted, access to the database is limited by rules for each account, and card details never reach our servers. No online service can promise perfect security, so please use a strong password that you don&apos;t use elsewhere.</p>,
        },
        {
          id: "transfers",
          title: "Where it is stored",
          body: <p>The services listed above may process data outside your country, including outside India and the EU. They may use it only to do their job for us.</p>,
        },
        {
          id: "children",
          title: "Children",
          body: <p>Launchevo is made for people building products, not for children. If you believe a child has given us personal data, write to us and we will delete it.</p>,
        },
        {
          id: "changes",
          title: "Changes",
          body: <p>If we change this policy, we will update the date at the top and announce material changes on the site or by email.</p>,
        },
        { id: "contact", title: "Privacy questions and complaints", body: <CompanyDetails /> },
      ]}
    />
  );
}
