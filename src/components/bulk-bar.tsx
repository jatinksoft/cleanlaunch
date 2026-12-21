"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import styles from "./bulk-bar.module.css";

/**
 * Toolbar for bulk actions on a table. Rows render plain checkboxes `<input type="checkbox" name="ids" form={formId}>`
 * (server markup, outside the form so each row can keep its own forms); this bar lives inside
 * `<form id={formId} action={…}>` and adds select-all, a live count and the action controls.
 * Buttons stay disabled until something is selected. A button with `data-confirm` asks first.
 */
export function BulkBar({ formId, label = "selected", children }: { formId: string; label?: string; children: React.ReactNode }) {
  const [count, setCount] = useState(0);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][name="ids"][form="${formId}"]`));
    const sync = () => {
      const all = boxes();
      setTotal(all.length);
      setCount(all.filter((b) => b.checked).length);
    };
    sync();
    const onChange = (e: Event) => {
      const t = e.target as HTMLInputElement | null;
      if (t?.name === "ids" && t.getAttribute("form") === formId) sync();
    };
    document.addEventListener("change", onChange);
    // Rows can change after an action re-renders the table.
    const form = document.getElementById(formId);
    const observer = new MutationObserver(sync);
    if (form?.parentElement) observer.observe(form.parentElement, { childList: true, subtree: true });
    return () => {
      document.removeEventListener("change", onChange);
      observer.disconnect();
    };
  }, [formId]);

  const setAll = (on: boolean) => {
    document.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][name="ids"][form="${formId}"]`).forEach((b) => { b.checked = on; });
    setCount(on ? total : 0);
  };

  return (
    <div className={styles.bar} data-active={count > 0 || undefined}>
      <label className={styles.all}>
        <input
          type="checkbox"
          checked={total > 0 && count === total}
          ref={(el) => { if (el) el.indeterminate = count > 0 && count < total; }}
          onChange={(e) => setAll(e.target.checked)}
          disabled={total === 0}
          aria-label="Select all"
        />
        <span>{count > 0 ? <><b>{count}</b> {label}</> : `Select all (${total})`}</span>
      </label>
      <fieldset className={styles.actions} disabled={count === 0}>
        {children}
        <Busy onDone={() => setAll(false)} />
      </fieldset>
      {count > 0 && <button type="button" className={styles.clear} onClick={() => setAll(false)}>Clear</button>}
    </div>
  );
}

/** "Saving…" while the action runs; clears the selection once it's done. */
function Busy({ onDone }: { onDone: () => void }) {
  const { pending } = useFormStatus();
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !pending) onDone();
    was.current = pending;
  }, [pending, onDone]);
  return pending ? <span className={styles.busy} role="status">Saving…</span> : null;
}

/** A bulk action button; with `confirm` it asks before submitting. */
export function BulkButton({ name = "op", value, confirm: ask, danger, children }: { name?: string; value: string; confirm?: string; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      name={name}
      value={value}
      className={`btn btn-sm ${danger ? styles.danger : "btn-ghost"}`}
      onClick={(e) => { if (ask && !window.confirm(ask)) e.preventDefault(); }}
    >
      {children}
    </button>
  );
}
