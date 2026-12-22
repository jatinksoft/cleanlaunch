"use client";

/** A form's submit button that asks first. For removals a maker can't undo. */
export function ConfirmSubmit({ message, className, label, children }: { message: string; className?: string; label?: string; children: React.ReactNode }) {
  return (
    <button type="submit" className={className} aria-label={label} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}
