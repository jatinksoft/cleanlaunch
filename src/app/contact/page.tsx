import type { Metadata } from "next";
import { pageOpenGraph } from "@/lib/seo";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { CompanyDetails } from "@/components/company-details";
import { InfoPage } from "@/components/info-page";
import { PageLd } from "@/components/json-ld";
import { SUPPORT_EMAIL as SUPPORT } from "@/lib/company";
import styles from "@/components/info-page.module.css";

const description = "Get in touch with the Launchevo team about your launch, a payment, partnerships or your account.";

export const metadata: Metadata = {
  title: "Contact",
  description,
  alternates: { canonical: "/contact" },
  openGraph: pageOpenGraph("/contact"),
};

export default function ContactPage() {
  const mail = (subject: string) => `mailto:${SUPPORT}?subject=${encodeURIComponent(subject)}`;
  return (
    <InfoPage
      kicker="Contact"
      title="Talk to the Launchevo team"
      lead={SUPPORT
        ? <>Write to <a href={`mailto:${SUPPORT}`}><strong>{SUPPORT}</strong></a>. A real person reads every message, usually within one working day.</>
        : <>Reply to any email you have received from us. A real person reads every message, usually within one working day.</>}
    >
      <PageLd type="ContactPage" path="/contact" name="Contact Launchevo" description={description} />
      <div className={styles.cards}>
        <div className={styles.card}>
          <span className={styles.cardIcon}><Icon name="rocket" size={20} /></span>
          <h3>Your launch</h3>
          <p>Questions about submitting, scheduling or editing your product.</p>
          {SUPPORT ? <a href={mail("Question about my launch")}>Email us</a> : <Link href="/faq">Read the FAQ</Link>}
        </div>
        <div className={styles.card}>
          <span className={styles.cardIcon}><Icon name="wallet" size={20} /></span>
          <h3>Payments &amp; receipts</h3>
          <p>A charge, an invoice or a <Link href="/refund-policy">refund</Link>. Include the receipt number from Billing.</p>
          {SUPPORT ? <a href={mail("Payment question")}>Email us</a> : <Link href="/dashboard/billing">Open Billing</Link>}
        </div>
        <div className={styles.card}>
          <span className={styles.cardIcon}><Icon name="users" size={20} /></span>
          <h3>Partnerships &amp; press</h3>
          <p>Directories, communities, investors and media who want to work with us.</p>
          {SUPPORT ? <a href={mail("Partnership")}>Email us</a> : <Link href="/about">About us</Link>}
        </div>
        <div className={styles.card}>
          <span className={styles.cardIcon}><Icon name="shield" size={20} /></span>
          <h3>Account &amp; privacy</h3>
          <p>Delete your account, export your data or report abuse.</p>
          {SUPPORT ? <a href={mail("Account or privacy request")}>Email us</a> : <Link href="/privacy">Privacy policy</Link>}
        </div>
      </div>
      <section className={styles.companyBox} aria-labelledby="company-h">
        <h2 id="company-h">Company details</h2>
        <CompanyDetails />
      </section>
    </InfoPage>
  );
}
