"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/icon";
import styles from "./tools.module.css";

/** State for an editable list of rows with stable keys (so removing one never mixes up inputs). */
export function useRows<T extends object>(blank: T, initial: number | T[] = 2, max = 30) {
  const [rows, setRows] = useState(() => (Array.isArray(initial) ? initial : Array.from({ length: initial }, () => blank)).map((value, id) => ({ id, value })));
  const nextId = useRef(rows.length);
  return {
    rows,
    values: rows.map((r) => r.value),
    full: rows.length >= max,
    add: () => {
      const id = nextId.current++;
      setRows((prev) => (prev.length >= max ? prev : [...prev, { id, value: blank }]));
    },
    remove: (id: number) => setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev)),
    replace: (values: T[]) => {
      const first = nextId.current;
      nextId.current += values.length;
      setRows(values.map((value, i) => ({ id: first + i, value })));
    },
    update: (id: number, patch: Partial<T>) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, value: { ...r.value, ...patch } } : r))),
  };
}

export function Row({ title, onRemove, children }: { title: string; onRemove?: () => void; children: React.ReactNode }) {
  return (
    <fieldset className={styles.row}>
      <legend>{title}</legend>
      {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${title.toLowerCase()}`}><Icon name="trash" size={16} /></button>}
      {children}
    </fieldset>
  );
}

export function AddRow({ onClick, disabled, children }: { onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return <button type="button" className={`btn btn-ghost btn-sm ${styles.addRow}`} onClick={onClick} disabled={disabled}><Icon name="plus" size={14} />{children}</button>;
}
