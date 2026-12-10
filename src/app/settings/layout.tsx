import { DashboardShell } from "@/app/dashboard/dashboard-shell";

// Per-visitor page (session, search query or one-time token): rendered per request, never prerendered.
export const instant = false;

/** Settings live inside the member area: same sidebar as the dashboard. */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell next="/settings">{children}</DashboardShell>;
}
