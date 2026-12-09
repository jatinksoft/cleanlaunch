"use client";

import { useActionState, useState } from "react";
import { reviewProduct, type ReviewState } from "@/app/admin/actions";
import styles from "@/components/console.module.css";
import { Icon } from "@/components/icon";

type Decision = "approve" | "changes" | "reject";

const CHECKS = [
  "Website loads over HTTPS and matches the listing",
  "Name, tagline and logo are clear and not misleading",
  "It's a real product, not spam, affiliate bait or a duplicate",
  "Category is correct",
];

const TEMPLATES: Record<Exclude<Decision, "approve">, string[]> = {
  changes: [
    "Please upload a clear, square logo (at least 240×240).",
    "Your tagline should explain what the product does in one sentence.",
    "Please add a description: what problem it solves and who it's for.",
    "The website link doesn't work. Please check the URL and resubmit.",
  ],
  reject: [
    "This looks like a duplicate of an existing listing.",
    "We couldn't verify this is a working product.",
    "This listing violates our content guidelines.",
  ],
};

export function ReviewForm({ productId, today, productName, requirePlan }: { productId: string; today: string; productName: string; requirePlan: boolean }) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(reviewProduct, {});
  const [decision, setDecision] = useState<Decision>("approve");
  const [checked, setChecked] = useState<boolean[]>(CHECKS.map(() => false));
  const [note, setNote] = useState("");

  const allChecked = checked.every(Boolean);
  const canSubmit =
    !pending && (decision === "approve" ? allChecked : note.trim().length >= (decision === "changes" ? 10 : 5));

  const label = { approve: "Approve & schedule", changes: "Send back to maker", reject: "Reject permanently" }[decision];
  const btnClass = decision === "reject" ? "btn btn-danger btn-block" : "btn btn-primary btn-block";

  return (
    <form action={action} className="panel" style={{ display: "grid", gap: "var(--space-4)" }}>
      <input type="hidden" name="id" value={productId} />
      <h2 style={{ fontSize: "var(--text-lg)" }}>Decision</h2>

      <div className={styles.tabs} role="radiogroup" aria-label="Decision">
        {(["approve", "changes", "reject"] as const).map((d) => (
          <label key={d}>
            <input type="radio" name="decision" value={d} checked={decision === d} onChange={() => setDecision(d)} />
            <Icon name={d === "approve" ? "check" : d === "changes" ? "edit" : "x"} size={16} />{d === "approve" ? "Approve" : d === "changes" ? "Changes" : "Reject"}
          </label>
        ))}
      </div>

      {decision === "approve" && (
        <>
          <fieldset style={{ border: 0, padding: 0, display: "grid", gap: "var(--space-2)" }}>
            <legend style={{ fontSize: "var(--text-sm)", fontWeight: 600, marginBottom: "var(--space-2)" }}>Quality checklist</legend>
            <ul className={styles.checklist}>
              {CHECKS.map((c, i) => (
                <li key={c}>
                  <label>
                    <input
                      type="checkbox"
                      checked={checked[i]}
                      onChange={(e) => setChecked((prev) => prev.map((v, j) => (j === i ? e.target.checked : v)))}
                    />
                    {c}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          {requirePlan && (
            <p className="notice" role="note">
              Plan required is on: unless it already has Premium, this product stays hidden until the maker buys a plan. Change it in Pricing → Listing policy.
            </p>
          )}

          <div className="field">
            <label htmlFor="launch_date">Launch date</label>
            <input id="launch_date" name="launch_date" type="date" className="input" min={today} defaultValue={today} />
            <small>Today = live immediately. A future date schedules the launch.</small>
          </div>

          <label style={{ display: "flex", gap: "var(--space-2)", fontSize: "var(--text-sm)", alignItems: "center" }}>
            <input type="checkbox" name="featured" style={{ accentColor: "var(--brand)" }} /> Feature on the homepage
          </label>
        </>
      )}

      {decision !== "approve" && (
        <div className="field">
          <label htmlFor="note">{decision === "changes" ? "What should the maker change?" : "Reason for rejection"}</label>
          <div className="chip-row">
            {TEMPLATES[decision].map((t) => (
              <button
                key={t}
                type="button"
                className="chip"
                style={{ cursor: "pointer", background: "none", textAlign: "left", fontSize: "var(--text-xs)" }}
                onClick={() => setNote((n) => (n ? `${n}\n${t}` : t))}
              >
                + {t}
              </button>
            ))}
          </div>
          <textarea
            id="note"
            name="note"
            className="input"
            rows={5}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={decision === "changes" ? "The maker sees this note and can resubmit." : "The maker sees this reason. Rejection is final."}
          />
          <small>{note.length}/1000 · sent to the maker as a notification</small>
        </div>
      )}

      {state.error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{state.error}</p>}

      <button
        className={btnClass}
        disabled={!canSubmit}
        onClick={(e) => {
          if (decision === "reject" && !confirm(`Reject "${productName}" permanently?`)) e.preventDefault();
        }}
      >
        {pending ? "Saving…" : label}
      </button>
      {decision === "approve" && !allChecked && (
        <small className="muted" style={{ textAlign: "center" }}>Tick every checklist item to approve.</small>
      )}
    </form>
  );
}
