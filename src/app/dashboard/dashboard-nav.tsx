"use client";

import Link from "next/link";
import { PendingBar } from "@/components/pending-bar";
import { usePathname } from "next/navigation";
import styles from "@/components/console.module.css";
import { Icon, type IconName } from "@/components/icon";

export type NavProduct = { slug: string; name: string; status: string };
type Item = { href: string; label: string; icon: IconName; exact?: boolean; count?: number };

/** Grouped sidebar. Your products sit under "My products" and open their workspace. */
export function DashboardNav({ unread, isAdmin, products }: { unread: number; isAdmin: boolean; products: NavProduct[] }) {
  const pathname = usePathname();
  const groups: { title: string; items: Item[] }[] = [
    { title: "Workspace", items: [
      { href: "/dashboard", label: "Overview", icon: "home", exact: true },
      { href: "/dashboard/products", label: "My products", icon: "box", exact: true },
    ] },
    { title: "Grow", items: [
      { href: "/dashboard/analytics", label: "Analytics", icon: "chart" },
      { href: "/dashboard/backlinks", label: "Directories & backlinks", icon: "link" },
    ] },
    { title: "Account", items: [
      { href: "/dashboard/notifications", label: "Notifications", icon: "bell", count: unread },
      { href: "/dashboard/upvoted", label: "Upvoted", icon: "upvote" },
      { href: "/dashboard/billing", label: "Plan & billing", icon: "wallet" },
      { href: "/settings", label: "Profile & settings", icon: "settings" },
      ...(isAdmin ? [{ href: "/admin", label: "Admin console", icon: "shield" as IconName }] : []),
    ] },
  ];
  const isActive = (i: Item) => (i.exact ? pathname === i.href : pathname.startsWith(i.href));

  return (
    <nav className={styles.nav} aria-label="Dashboard">
      {groups.map((g) => (
        <div key={g.title} className={styles.navGroup}>
          <p className={styles.sideTitle}>{g.title}</p>
          {g.items.map((item) => (
            <div key={item.href} className={styles.navBlock}>
              <Link href={item.href} className={styles.navItem} aria-current={isActive(item) ? "page" : undefined}>
                <Icon name={item.icon} />
                {item.label}
                {item.count ? <span className={styles.count}>{item.count}</span> : null}
                <PendingBar />
              </Link>
              {item.href === "/dashboard/products" && products.length > 0 && (
                <ul className={styles.subNav}>
                  {products.map((p) => {
                    const href = `/dashboard/products/${p.slug}`;
                    return (
                      <li key={p.slug}>
                        <Link href={href} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined}>
                          <i data-status={p.status} aria-hidden="true" />
                          <span className="ugc">{p.name}</span>
                          <PendingBar />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </div>
      ))}
    </nav>
  );
}
