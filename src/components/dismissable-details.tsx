"use client";

import { useEffect, useRef } from "react";

/**
 * A <details> dropdown that also closes on an outside click, on Escape (focus returns to the toggle)
 * and after picking a link inside it. Still works as a plain <details> before hydration.
 * Listeners exist only while it is open.
 */
export function DismissableDetails({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cleanup: (() => void) | undefined;

    const close = () => { el.open = false; };
    const onPointer = (e: PointerEvent) => { if (!el.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      el.querySelector("summary")?.focus();
    };
    const onClick = (e: MouseEvent) => { if ((e.target as Element).closest("a")) close(); };

    const onToggle = () => {
      cleanup?.();
      cleanup = undefined;
      if (!el.open) return;
      document.addEventListener("pointerdown", onPointer);
      document.addEventListener("keydown", onKey);
      el.addEventListener("click", onClick);
      cleanup = () => {
        document.removeEventListener("pointerdown", onPointer);
        document.removeEventListener("keydown", onKey);
        el.removeEventListener("click", onClick);
      };
    };

    el.addEventListener("toggle", onToggle);
    onToggle();
    return () => { el.removeEventListener("toggle", onToggle); cleanup?.(); };
  }, []);

  return <details ref={ref} className={className}>{children}</details>;
}
