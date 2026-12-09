"use client";

import { useActionState } from "react";
import { resetTemplateAction, syncTemplatesAction, testTemplateAction, type EmailSettingsState } from "./actions";
import { Icon } from "@/components/icon";

const msg = (s: EmailSettingsState) =>
  s.error ? <small role="alert" style={{ color: "var(--danger)", overflowWrap: "anywhere" }}>{s.error}</small>
  : s.ok ? <small role="status" style={{ color: "var(--success)" }}>{s.ok}</small>
  : null;

export function SyncTemplatesButton({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<EmailSettingsState>(syncTemplatesAction, {});
  return (
    <form action={action} style={{ display: "grid", gap: "var(--space-1)", justifyItems: "end" }}>
      <button className="btn btn-primary btn-sm" disabled={disabled || pending}>
        <Icon name="upload" size={14} />{pending ? "Syncing… (up to a minute)" : "Sync missing to Resend"}
      </button>
      {msg(state)}
    </form>
  );
}

/** Test + reset for one template row. */
export function TemplateRowActions({ id, canReset }: { id: string; canReset: boolean }) {
  const [testState, test, testing] = useActionState<EmailSettingsState, FormData>(testTemplateAction, {});
  const [resetState, reset, resetting] = useActionState<EmailSettingsState, FormData>(resetTemplateAction, {});
  return (
    <div style={{ display: "grid", gap: 2, justifyItems: "end" }}>
      <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", justifyContent: "flex-end" }}>
        <a className="btn btn-ghost btn-sm" href={`/admin/email/preview/${id}`} target="_blank" rel="noreferrer">Preview</a>
        <form action={test}>
          <input type="hidden" name="id" value={id} />
          <button className="btn btn-ghost btn-sm" disabled={testing}>{testing ? "Sending…" : "Send test"}</button>
        </form>
        {canReset && (
          <form
            action={reset}
            onSubmit={(e) => { if (!confirm("Overwrite this template in Resend with the default design? Your edits there will be lost.")) e.preventDefault(); }}
          >
            <input type="hidden" name="id" value={id} />
            <button className="btn btn-ghost btn-sm" disabled={resetting}>{resetting ? "Resetting…" : "Reset"}</button>
          </form>
        )}
      </div>
      {msg(testState)}
      {msg(resetState)}
    </div>
  );
}
