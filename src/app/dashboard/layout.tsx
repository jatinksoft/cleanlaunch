import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getOnboarding, getProfileRole } from "@/lib/products";
import { Icon } from "@/components/icon";
import { getUnreadCount } from "@/lib/dashboard";
import { initials } from "@/lib/format";
import { DashboardNav } from "./dashboard-nav";
import styles from "@/components/console.module.css";

export const metadata: Metadata = { title: { default: "Dashboard", template: "%s · Dashboard" }, robots: { index: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/dashboard");
  const [profile, unread, onboarding] = await Promise.all([getProfileRole(user.id), getUnreadCount(user.id), getOnboarding(user.id)]);
  // Finish onboarding before the dashboard (null = migration 0006 not applied yet: skip the gate).
  if (onboarding && !onboarding.onboarded_at) redirect("/welcome");

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.me}>
          <span className={styles.meAvatar} aria-hidden="true">{initials(profile?.full_name ?? user.email)}</span>
          <div>
            <strong className="ugc">{profile?.full_name ?? "Your account"}</strong>
            <span>{user.email}</span>
          </div>
        </div>
        <Link href="/submit" className="btn btn-primary btn-block btn-sm" style={{ marginBottom: "var(--space-4)" }}><Icon name="plus" size={16} />New launch</Link>
        <DashboardNav unread={unread} isAdmin={profile?.role === "admin"} />
      </aside>
      <div className={styles.main}>{children}</div>
    </div>
  );
}
