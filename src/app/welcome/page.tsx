import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCategories, getOnboarding } from "@/lib/products";
import { Icon } from "@/components/icon";
import { OnboardingForm } from "./onboarding-form";
import styles from "./welcome.module.css";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Set up your account", robots: { index: false } };

export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const { edit } = await searchParams;
  const user = await requireUser("/welcome");
  const [profile, categories] = await Promise.all([getOnboarding(user.id), getCategories()]);
  if (profile?.onboarded_at && edit !== "1") redirect("/dashboard");
  const firstName = profile?.full_name?.split(" ")[0];

  return (
    <div className={`container ${styles.wrap}`}>
      <div className={styles.badge} aria-hidden="true"><Icon name="check" size={30} strokeWidth={2.5} /></div>
      <h1 className="ugc">Welcome{firstName ? `, ${firstName}` : ""}!</h1>
      <p className="muted">Your email is confirmed. Three quick steps and you&apos;re ready to go.</p>
      <OnboardingForm profile={profile} categories={categories} />
    </div>
  );
}
