import { DashboardShell } from "@/app/dashboard/dashboard-shell";

/** Settings live inside the member area: same sidebar as the dashboard. */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell next="/settings">{children}</DashboardShell>;
}
