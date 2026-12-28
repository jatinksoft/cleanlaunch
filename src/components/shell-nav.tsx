"use client";

import Link from "next/link";
import { PendingBar } from "@/components/pending-bar";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
import styles from "./app-shell.module.css";

export type ShellLink = { href: string; label: string; icon: IconName; badge?: string | number; /** Also highlight on pages below this one. */ section?: boolean };

/** A name with its pages below it. */
type ShellGroup = { label: string; icon: IconName; children: { href: string; label: string }[] };
export type ShellItem = ShellLink | ShellGroup;

/** Sidebar link group; highlights the current page. */
export function ShellNav({ title, items, className }: { title: string; items: ShellItem[]; className?: string }) {
  const path = usePathname();
  return (
    <nav className={className} aria-label={title}>
      <p>{title}</p>
      {items.map((i) => "children" in i ? (
        <div key={i.label} className={styles.group} role="group" aria-label={i.label}>
          <span><Icon name={i.icon} size={16} />{i.label}</span>
          {i.children.map((c) => <Link key={c.href} href={c.href} aria-current={path === c.href ? "page" : undefined}><span>{c.label}</span><PendingBar /></Link>)}
        </div>
      ) : (
        <Link key={i.href} href={i.href} aria-current={path === i.href ? "page" : i.section && path.startsWith(`${i.href}/`) ? "true" : undefined}>
          <Icon name={i.icon} size={16} />
          <span>{i.label}</span>
          {i.badge !== undefined && <em>{i.badge}</em>}
          <PendingBar />
        </Link>
      ))}
    </nav>
  );
}
