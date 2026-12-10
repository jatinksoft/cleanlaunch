import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import Link from "next/link";
import { getCategories } from "@/lib/products";
import { getSiteSettings } from "@/lib/site-settings";
import { SubmitForm } from "./submit-form";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Launch your product", robots: { index: false } };

export default async function SubmitPage() {
  const [, categories, { requirePlan }] = await Promise.all([requireUser("/submit"), getCategories(), getSiteSettings()]);

  return (
    <div className="container page" style={{ maxWidth: 1100 }}>
      <header className="page-head">
        <h1>Launch your product</h1>
        <p className="muted">
          Five short steps. Your draft saves as you type, and the readiness score shows exactly what makes a listing stand out. Every submission gets a human review within 24 hours.
        </p>
        {requirePlan && (
          <p className="notice" role="note">
            Review is free. After approval, choose a <Link href="/pricing#premium">plan</Link> to publish your listing: it goes live as soon as the payment is done.
          </p>
        )}
      </header>
      <SubmitForm categories={categories} />
    </div>
  );
}
