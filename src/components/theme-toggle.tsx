"use client";

import { Icon } from "@/components/icon";

/** Flips light/dark and remembers it. The icon is chosen by CSS, so server and client HTML always match. */
export function ThemeToggle({ className }: { className?: string }) {
  function toggle() {
    const root = document.documentElement;
    const current = root.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
  }
  return (
    <button type="button" onClick={toggle} className={`theme-toggle ${className ?? ""}`} aria-label="Toggle light or dark theme" title="Toggle theme">
      <Icon name="moon" size={20} className="icon-moon" />
      <Icon name="sun" size={20} className="icon-sun" />
    </button>
  );
}
