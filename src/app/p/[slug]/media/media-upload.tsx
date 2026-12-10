"use client";

import { useActionState } from "react";
import { Icon } from "@/components/icon";
import { compressImage } from "@/lib/image-compress";
import type { ActionState } from "@/app/products/actions";
import { uploadScreenshot } from "../extras-actions";

export function MediaUpload({ productId, slug }: { productId: string; slug: string }) {
  // Compress in the browser first: smaller upload, and always within the 1 MB storage limit.
  const [state, action, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const file = fd.get("file");
    if (file instanceof File && file.size > 0) fd.set("file", await compressImage(file));
    return uploadScreenshot(prev, fd);
  }, {});
  return (
    <form action={action} className="panel" style={{ display: "grid", gap: "var(--space-3)" }}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="slug" value={slug} />
      <div className="field">
        <label htmlFor="file">Add a screenshot</label>
        <input id="file" name="file" type="file" accept="image/png,image/jpeg,image/webp" required className="input" />
        {state.fieldErrors?.file && <p className="error">{state.fieldErrors.file[0]}</p>}
      </div>
      <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center", flexWrap: "wrap" }}>
        <button className="btn btn-primary btn-sm" disabled={pending}><Icon name="upload" size={14} />{pending ? "Uploading…" : "Upload"}</button>
        {state.success && <span role="status" style={{ color: "var(--success)", fontSize: "var(--text-sm)" }}>{state.success}</span>}
        {state.error && <span role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{state.error}</span>}
      </div>
    </form>
  );
}
