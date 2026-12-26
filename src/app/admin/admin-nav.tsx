"use client";

import { Fragment } from "react";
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
  {
    href: "/admin/directories", label: "Directories", icon: "satellite", exact: true,
    children: [
      { href: "/admin/directories/orders", label: "Orders", badge: "orders" as const },
      { href: "/admin/directories/packages", label: "Packages" },
    ],
  },
  { href: "/admin/email", label: "Email", icon: "mail" },
  { href: "/admin/campaigns", label: "Campaigns", icon: "megaphone" },
  { href: "/admin/waitlist", label: "Waitlist", icon: "rocket" },
  { href: "/admin/sources", label: "Sign-up sources", icon: "target" },
  { href: "/admin/users", label: "Users", icon: "users" },
  { href: "/admin/activity", label: "Activity log", icon: "activity" },
];

type Item = { href: string; label: string; icon: string; exact?: boolean; badge?: "products" | "orders"; children?: { href: string; label: string; badge?: "orders" }[] };

export function AdminNav({ pendingProducts, openOrders }: { pendingProducts: number; openOrders: number }) {
  const pathname = usePathname();
  const counts = { products: pendingProducts, orders: openOrders };

  return (
    <nav className={styles.nav} aria-label="Admin">
      {(ITEMS as Item[]).map((item) => {
        // A parent with sub-pages is active on its own pages (e.g. /admin/directories/<id>), not on a child's.
        const inChild = item.children?.some((c) => pathname === c.href || pathname.startsWith(`${c.href}/`));
        const active = item.children
          ? !inChild && (pathname === item.href || pathname.startsWith(`${item.href}/`))
          : item.exact ? pathname === item.href : pathname.startsWith(item.href);
        const count = item.badge ? counts[item.badge] : 0;
        return (
          <Fragment key={item.href}>
            <Link href={item.href} className={styles.navItem} aria-current={active ? "page" : undefined}>
              <Icon name={item.icon as IconName} />
              {item.label}
              {count > 0 && <span className={styles.count}>{count}</span>}
              <PendingBar />
            </Link>
            {item.children && (
              <ul className={styles.subNav}>
                {item.children.map((c) => {
                  const n = c.badge ? counts[c.badge] : 0;
                  return (
                    <li key={c.href}>
                      <Link href={c.href} aria-current={pathname === c.href || pathname.startsWith(`${c.href}/`) ? "page" : undefined}>
                        <span>{c.label}</span>
                        {n > 0 && <b className={styles.subCount}>{n}</b>}
                        <PendingBar />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
