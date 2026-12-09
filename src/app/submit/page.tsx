import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getCategories } from "@/lib/products";
import { SubmitForm } from "./submit-form";

export const metadata: Metadata = { title: "Launch your product", robots: { index: false } };

export default async function SubmitPage() {
  await requireUser("/submit");
  const categories = await getCategories();

  return (
    <div className="container page" style={{ maxWidth: 1100 }}>
      <header className="page-head">
        <h1>Launch your product</h1>
        <p className="muted">
          Five short steps. Your draft saves as you type, and the readiness score shows exactly what makes a listing stand out. Every submission gets a human review within 24 hours.
        </p>
      </header>
      <SubmitForm categories={categories} />
    </div>
  );
}
