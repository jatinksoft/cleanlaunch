"use client";

import Link from "next/link";
import { PendingBar } from "@/components/pending-bar";
import { usePathname } from "next/navigation";
import styles from "@/components/console.module.css";
import { Icon, type IconName } from "@/components/icon";

const ITEMS = [
  { href: "/admin", label: "Overview", icon: "chart", exact: true },
  { href: "/admin/review", label: "Review queue", icon: "inbox", badge: "products" as const },
  { href: "/admin/products", label: "All products", icon: "box" },
  { href: "/admin/payments", label: "Payments", icon: "wallet" },
  { href: "/admin/pricing", label: "Pricing", icon: "tag" },
  { href: "/admin/packages", label: "Packages", icon: "gift" },
  { href: "/admin/directories", label: "Directories", icon: "satellite" },
  { href: "/admin/email", label: "Email", icon: "mail" },
  { href: "/admin/waitlist", label: "Waitlist", icon: "rocket" },
  { href: "/admin/users", label: "Users", icon: "users" },
  { href: "/admin/activity", label: "Activity log", icon: "activity" },
];

export function AdminNav({ pendingProducts }: { pendingProducts: number }) {
  const pathname = usePathname();
  const counts = { products: pendingProducts };

  return (
    <nav className={styles.nav} aria-label="Admin">
      {ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        const count = item.badge ? counts[item.badge] : 0;
        return (
          <Link key={item.href} href={item.href} className={styles.navItem} aria-current={active ? "page" : undefined}>
            <Icon name={item.icon as IconName} />
            {item.label}
            {count > 0 && <span className={styles.count}>{count}</span>}
            <PendingBar />
          </Link>
        );
      })}
    </nav>
  );
}
