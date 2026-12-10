import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { getUnreadCount } from "@/lib/dashboard";
import { initials } from "@/lib/format";
import { Icon } from "@/components/icon";
import { DashboardNav } from "./dashboard-nav";
import styles from "@/components/console.module.css";

/**
 * The signed-in member area: sidebar (who you are, New launch, nav) + content.
 * Shared by /dashboard/* and /settings so every account page looks and navigates the same.
 * Both queries are request-cached and shared with the site header.
 */
export async function DashboardShell({ next, children }: { next: string; children: React.ReactNode }) {
  const user = await requireUser(next);
  const [profile, unread] = await Promise.all([getProfileRole(user.id), getUnreadCount(user.id)]);
  // Finish onboarding first (undefined = migration 0006 not applied yet: skip the gate).
  if (profile && profile.onboarded_at === null) redirect("/welcome");

  return (
    <div className={styles.shell} data-console>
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
