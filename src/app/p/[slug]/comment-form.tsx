"use client";

import { useActionState, useEffect, useRef } from "react";
import { addComment, type ActionState } from "@/app/products/actions";

export function CommentForm({ productId, slug }: { productId: string; slug: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addComment, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  const err = state.fieldErrors?.body?.[0] ?? state.error;

  return (
    <form ref={formRef} action={action} className="field">
      <input type="hidden" name="product_id" value={productId} />
      <input type="hidden" name="slug" value={slug} />
      <label htmlFor="body" className="sr-only">Your comment</label>
      <textarea
        id="body"
        name="body"
        className="input"
        placeholder="What do you think? Ask the maker a question or share feedback…"
        maxLength={2000}
        rows={3}
        required
        aria-invalid={Boolean(err)}
      />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--space-3)" }}>
        <span className="error" role="alert">{err}</span>
        <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Posting…" : "Post comment"}</button>
      </div>
    </form>
  );
}
