"use client";

import { Icon } from "@/components/icon";

/** Print or save as PDF (the browser's print dialog). */
export function PrintButton() {
  return (
    <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
      <Icon name="upload" size={14} />Download PDF
    </button>
  );
}
