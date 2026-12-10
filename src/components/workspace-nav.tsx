"use client";

import { ShellNav, type ShellLink } from "@/components/shell-nav";
import { useViewer } from "@/components/viewer";

const BASE: ShellLink[] = [
  { href: "/dashboard", label: "Dashboard", icon: "chart" },
  { href: "/dashboard/products", label: "My products", icon: "box" },
  { href: "/dashboard/notifications", label: "Notifications", icon: "bell" },
];
const ADMIN: ShellLink = { href: "/admin", label: "Admin console", icon: "shield" };

/** Signed-in sidebar links. Reads the viewer store, so the sidebar itself stays CDN-cacheable. */
export function WorkspaceNav({ className }: { className?: string }) {
  const v = useViewer();
  if (!v.authed) return null;
  return <ShellNav title="Workspace" items={v.admin ? [...BASE, ADMIN] : BASE} className={className} />;
}
