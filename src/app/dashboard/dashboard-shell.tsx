import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getProfileRole } from "@/lib/products";
import { getUnreadCount } from "@/lib/dashboard";
import { createClient } from "@/lib/supabase/server";
import { initials } from "@/lib/format";
import { Icon } from "@/components/icon";
import { DashboardNav, type NavProduct } from "./dashboard-nav";
import styles from "@/components/console.module.css";

/**
 * The signed-in member area: sidebar (who you are, New launch, nav with your products) + content.
 * Shared by /dashboard/* and /settings so every account page looks and navigates the same.
 * Centred at a max width like the public pages; all three reads run in one parallel round.
 */
export async function DashboardShell({ next, children }: { next: string; children: React.ReactNode }) {
  const user = await requireUser(next);
  const supabase = await createClient();
  const [profile, unread, { data: mine }] = await Promise.all([
    getProfileRole(user.id),
    getUnreadCount(user.id),
    supabase.from("products").select("slug, name, status").eq("maker_id", user.id).order("created_at", { ascending: false }).limit(8),
  ]);
  // Finish onboarding first (undefined = migration 0006 not applied yet: skip the gate).
  if (profile && profile.onboarded_at === null) redirect("/welcome");

  return (
    <div className={`container ${styles.shell}`} data-console>
      <aside className={styles.sidebar}>
        <div className={styles.me}>
          <span className={styles.meAvatar} aria-hidden="true">{initials(profile?.full_name ?? user.email)}</span>
          <div>
            <strong className="ugc">{profile?.full_name ?? "Your account"}</strong>
            <span>{user.email}</span>
          </div>
        </div>
        <Link href="/submit" className={`btn btn-primary btn-block btn-sm ${styles.newBtn}`}><Icon name="plus" size={16} />New launch</Link>
        <DashboardNav unread={unread} isAdmin={profile?.role === "admin"} products={(mine ?? []) as NavProduct[]} />
        <Link href="/" className={styles.backSite}><Icon name="arrowLeft" size={14} />Back to launches</Link>
      </aside>
      <div className={styles.main}>{children}</div>
    </div>
  );
}
