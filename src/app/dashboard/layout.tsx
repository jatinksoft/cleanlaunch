import type { Metadata } from "next";
import { DashboardShell } from "./dashboard-shell";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

export const metadata: Metadata = { title: { default: "Dashboard", template: "%s · Dashboard" }, robots: { index: false } };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell next="/dashboard">{children}</DashboardShell>;
}
