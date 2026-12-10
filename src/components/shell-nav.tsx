"use client";

import Link from "next/link";
import { PendingBar } from "@/components/pending-bar";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";

export type ShellLink = { href: string; label: string; icon: IconName; badge?: string | number };

/** Sidebar link group; highlights the current page. */
export function ShellNav({ title, items, className }: { title: string; items: ShellLink[]; className?: string }) {
  const path = usePathname();
  return (
    <nav className={className} aria-label={title}>
      <p>{title}</p>
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={path === i.href ? "page" : undefined}>
          <Icon name={i.icon} size={16} />
          <span>{i.label}</span>
          {i.badge !== undefined && <em>{i.badge}</em>}
          <PendingBar />
        </Link>
      ))}
    </nav>
  );
}
