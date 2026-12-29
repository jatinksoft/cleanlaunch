import Link from "next/link";
import { COMPANY, COMPANY_ADDRESS, COMPANY_TEL, SUPPORT_EMAIL } from "@/lib/company";
import styles from "./info-page.module.css";

/** Company name, address and ways to reach us. Used on the contact page and at the end of every policy. */
export function CompanyDetails() {
  return (
    <dl className={styles.company}>
      <div><dt>Company</dt><dd>{COMPANY.name}</dd></div>
      <div><dt>Email</dt><dd>{SUPPORT_EMAIL ? <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> : <Link href="/contact">Contact page</Link>}</dd></div>
      <div><dt>Phone</dt><dd><a href={COMPANY_TEL}>{COMPANY.phone}</a></dd></div>
      <div><dt>Hours</dt><dd>{COMPANY.hours}</dd></div>
      <div><dt>Address</dt><dd>{COMPANY_ADDRESS}</dd></div>
    </dl>
  );
}
