"use client";

import { isValidElement, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/icon";
import styles from "./tools.module.css";

/**
 * What a tool makes from its form. Beside the form when there is room (see .toolBox in tools-page.module.css).
 * On narrow screens it comes after the form, with a button that leads there while it is out of sight.
 */
export function Result({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([e]) => setBelow(!e.isIntersecting && e.boundingClientRect.top > 0), { rootMargin: "0px 0px -120px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Nothing made yet, only the line that says what to fill in: no reason to go there.
  const empty = !children || (isValidElement<{ className?: string }>(children) && !!children.props.className?.includes(styles.empty));
  return (
    <div ref={ref} className={styles.result} data-result>
      {children}
      {below && !empty && createPortal(<button type="button" className={`btn btn-primary btn-sm ${styles.jump}`} onClick={() => ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>See result<Icon name="arrowRight" size={14} style={{ rotate: "90deg" }} /></button>, document.body)}
    </div>
  );
}
