"use client";

import { useEffect } from "react";
import styles from "./launch.module.css";

/**
 * "Join the waitlist" / "Get my invite link" links point at #lp-email. A plain hash jump snaps the page;
 * this glides to the hero form instead, centres it, then focuses the email field and pulses the form once.
 * After joining, the form is replaced by the invite box, so the jump lands on that.
 */
export function EmailJump() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href="#lp-email"]');
      if (!a) return;
      const input = document.getElementById("lp-email") as HTMLInputElement | null;
      const target = input?.closest("form") ?? document.querySelector<HTMLElement>("[data-invite]") ?? document.getElementById("lp-title");
      if (!target) return;
      e.preventDefault();

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });

      let done = false;
      const land = () => {
        if (done) return;
        done = true;
        window.removeEventListener("scrollend", land);
        input?.focus({ preventScroll: true });
        target.classList.remove(styles.landed);
        void target.offsetWidth; // restart the pulse on repeat clicks
        target.classList.add(styles.landed);
        window.setTimeout(() => target.classList.remove(styles.landed), 1400);
      };
      window.addEventListener("scrollend", land, { once: true });
      window.setTimeout(land, reduce ? 0 : 900); // browsers without scrollend, or no scroll needed
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
