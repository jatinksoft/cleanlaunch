import { AppShell } from "@/components/app-shell";

/**
 * Browsing pages (home, all launches, product, maker profile) share the
 * three-column shell. As a layout it is rendered once and kept across
 * navigation, so the sidebars stay put and only the centre column changes.
 */
export default function BrowseLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
