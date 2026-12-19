"use client";

import Link from "next/link";
import { PendingBar } from "@/components/pending-bar";
import { usePathname } from "next/navigation";
import styles from "@/components/console.module.css";
import { Icon, type IconName } from "@/components/icon";

export function DashboardNav({ unread, isAdmin }: { unread: number; isAdmin: boolean }) {
  const pathname = usePathname();
  const items = [
    { href: "/dashboard", label: "Overview", icon: "home", exact: true },
    { href: "/dashboard/products", label: "My products", icon: "box" },
    { href: "/dashboard/analytics", label: "Analytics", icon: "chart" },
    { href: "/dashboard/backlinks", label: "Directories & backlinks", icon: "link" },
    { href: "/dashboard/notifications", label: "Notifications", icon: "bell", count: unread },
    { href: "/dashboard/upvoted", label: "Upvoted", icon: "upvote" },
    { href: "/dashboard/billing", label: "Plan & billing", icon: "wallet" },
    { href: "/settings", label: "Profile & settings", icon: "settings" },
    ...(isAdmin ? [{ href: "/admin", label: "Admin console", icon: "shield" }] : []),
  ];

  return (
    <nav className={styles.nav} aria-label="Dashboard">
      {items.map((item) => {
        const active = "exact" in item && item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link key={item.href} href={item.href} className={styles.navItem} aria-current={active ? "page" : undefined}>
            <Icon name={item.icon as IconName} />
            {item.label}
            {"count" in item && item.count ? <span className={styles.count}>{item.count}</span> : null}
            <PendingBar />
          </Link>
        );
      })}
    </nav>
  );
}
