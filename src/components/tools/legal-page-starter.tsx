"use client";

import { useState, useSyncExternalStore } from "react";
import { Output } from "./output";
import { Result } from "./result";
import { TextField } from "./text-field";
import styles from "./tools.module.css";

const DATA = [
  ["account", "Account details (name and email)"],
  ["payments", "Payments (handled by a payment provider)"],
  ["analytics", "Usage analytics"],
  ["cookies", "Cookies"],
  ["support", "Support messages"],
] as const;
type DataKey = (typeof DATA)[number][0];

const LINE: Record<DataKey, string> = {
  account: "Account details, such as your name and email address, so we can create and run your account.",
  payments: "Payment details. Payments are handled by our payment provider, and we never store your full card number.",
  analytics: "Usage data, such as the pages you visit, so we can understand and improve the product.",
  cookies: "Cookies and similar tools that keep you signed in and remember your settings.",
  support: "Messages you send us, so we can answer your questions.",
};

const noUpdates = () => () => {};
const today = () => new Date().toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });

export default function LegalPageStarter() {
  const [f, setF] = useState({ company: "", product: "", site: "", email: "", country: "" });
  const [data, setData] = useState<Record<DataKey, boolean>>({ account: true, payments: false, analytics: true, cookies: true, support: true });
  const set = (key: keyof typeof f) => (value: string) => setF((p) => ({ ...p, [key]: value }));
  const company = f.company.trim() || "[Company name]";
  const product = f.product.trim() || "[Product name]";
  const site = f.site.trim() || "[yourproduct.com]";
  const email = f.email.trim() || "[contact email]";
  const country = f.country.trim() || "[Country]";
  // The page is prerendered: the build's date must not end up in it.
  const date = useSyncExternalStore(noUpdates, today, () => "[date]");
  const collected = DATA.filter(([k]) => data[k]).map(([k]) => `- ${LINE[k]}`).join("\n");

  const privacy = `Privacy Policy for ${product}
Last updated: ${date}

${company} ("we") runs ${product} at ${site}. This page explains what we collect and why.

What we collect
${collected || "- We do not collect personal data."}

How we use it
We use this information to run ${product}, to support you and to improve the product. We do not sell your personal data.

Sharing
We share data only with the services that help us run ${product} (for example hosting${data.payments ? ", payments" : ""}${data.analytics ? " and analytics" : ""}), or when the law requires it.

Your choices
You can ask us to show, correct or delete your data at any time. Write to ${email}.

Changes
If we change this policy, we will update the date above.

Contact
${email}`;

  const terms = `Terms of Service for ${product}
Last updated: ${date}

By using ${product} at ${site}, you agree to these terms.

1. Your account
Keep your login details safe. You are responsible for what happens under your account.

2. Acceptable use
Do not use ${product} to break the law, harm others or attack our systems.

3. Your content
You keep ownership of what you add to ${product}. You allow us to store and show it only as needed to run the service.

4. Payments
${data.payments ? "Paid plans renew until you cancel. You can cancel at any time and keep access until the end of the period you paid for." : "If we add paid plans, we will tell you the price and billing terms before you pay."}

5. Changes and ending
We may change or stop ${product}. We will try to give notice first. You may stop using it at any time.

6. Liability
${product} is provided "as is". To the extent the law allows, ${company} is not liable for indirect or lost profits.

7. Law
These terms follow the laws of ${country}.

Contact
${email}`;

  return (
    <>
      <div className={`panel ${styles.form}`}>
        <div className={styles.two}>
          <TextField label="Company or your name" value={f.company} onChange={set("company")} placeholder="Acme Labs" />
          <TextField label="Product name" value={f.product} onChange={set("product")} placeholder="Acme" />
        </div>
        <div className={styles.two}>
          <TextField label="Site address" value={f.site} onChange={set("site")} placeholder="acme.com" />
          <TextField label="Contact email" value={f.email} onChange={set("email")} placeholder="hello@acme.com" />
        </div>
        <TextField label="Country whose law applies" value={f.country} onChange={set("country")} placeholder="India" />
        <fieldset className={styles.switches}>
          <legend>What do you collect?</legend>
          {DATA.map(([key, label]) => (
            <label key={key}>
              <input type="checkbox" checked={data[key]} onChange={(e) => { const { checked } = e.target; setData((d) => ({ ...d, [key]: checked })); }} />
              <span><strong>{label}</strong></span>
            </label>
          ))}
        </fieldset>
        <p className={styles.note}>These are starting templates, not legal advice. Have a lawyer check them before you rely on them, especially if you have users in the EU, UK or California.</p>
      </div>
      <Result>
        <Output title="Privacy policy" fileName="privacy-policy.txt" text={privacy} />
        <Output title="Terms of service" fileName="terms-of-service.txt" text={terms} />
      </Result>
    </>
  );
}
