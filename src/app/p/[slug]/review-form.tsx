"use client";

import { useActionState } from "react";
import { saveReview } from "./extras-actions";
import styles from "./product.module.css";

export function ReviewForm({ productId, slug, existing }: { productId: string; slug: string; existing: { rating: number; body: string | null } | null }) {
  const [state, action, pending] = useActionState(saveReview, {});
  const rating = state.values?.rating ?? String(existing?.rating ?? "");
  const body = state.values?.body ?? existing?.body ?? "";

  return (
    <form action={action} className={`panel ${styles.reviewForm}`} key={state.values ? JSON.stringify(state.values) : "init"}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="slug" value={slug} />
      <fieldset className={styles.starInput}>
        <legend>{existing ? "Update your rating" : "Rate this product"}</legend>
        {/* Reversed DOM order + row-reverse lets pure CSS highlight all stars up to the hovered/checked one. */}
        <div>
          {[5, 4, 3, 2, 1].map((n) => (
            <label key={n} title={`${n} star${n > 1 ? "s" : ""}`}>
              <input type="radio" name="rating" value={n} defaultChecked={rating === String(n)} required />
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" /></svg>
              <span className="sr-only">{n} star{n > 1 ? "s" : ""}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {state.fieldErrors?.rating && <p className="error" style={{ color: "var(--danger)", fontSize: "var(--text-xs)" }}>{state.fieldErrors.rating[0]}</p>}
      <label htmlFor="review-body" className="sr-only">Your review</label>
      <textarea id="review-body" name="body" className="input" rows={3} maxLength={1000} placeholder="What did you like? What could be better? (optional)" defaultValue={body} />
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", flexWrap: "wrap" }}>
        <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Saving…" : existing ? "Update review" : "Post review"}</button>
        {state.success && <span role="status" style={{ color: "var(--success)", fontSize: "var(--text-sm)" }}>{state.success}</span>}
        {state.error && <span role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{state.error}</span>}
      </div>
    </form>
  );
}
