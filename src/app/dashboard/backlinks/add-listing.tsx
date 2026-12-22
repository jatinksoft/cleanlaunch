"use client";

import { useActionState, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { addExistingListing, type AddState } from "./actions";
import styles from "./backlinks.module.css";

/** "Already listed somewhere?": add a listing made before Launchevo, on a known directory or any site. */
export function AddListing({ directories, products, productId }: {
  directories: { slug: string; name: string }[];
  products: { id: string; name: string }[];
  /** Preselected product (the tab being viewed). */
  productId?: string;
}) {
  const [choice, setChoice] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<AddState, FormData>(async (prev, data) => {
    const res = await addExistingListing(prev, data);
    if (res.ok) { form.current?.reset(); setChoice(""); }
    return res;
  }, {});
  const other = choice === "other";

  return (
    <details className={styles.add}>
      <summary><Icon name="plus" size={15} />Already listed somewhere? Add it</summary>
      <form ref={form} action={action} className={styles.addForm}>
        {products.length > 0 && (
          <label className="field">
            <span>For which product?</span>
            <select className="input" name="product" defaultValue={productId ?? products[0].id}>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        <label className="field">
          <span>Where is it listed?</span>
          <select className="input" name="directory" required value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="" disabled>Pick a directory…</option>
            <option value="other">Another site (not in the list)</option>
            {directories.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
          </select>
        </label>
        {other && (
          <label className="field">
            <span>Site name</span>
            <input className="input" name="name" maxLength={60} placeholder="e.g. Indie Hackers" />
          </label>
        )}
        <label className="field">
          <span>Link to your listing</span>
          <input className="input" name="url" type="url" required pattern="https://.*" maxLength={500} placeholder="https://…" />
        </label>
        {other && (
          <p className={styles.check}>We open the page and check it links to your site. Dofollow or nofollow is read from the link itself.</p>
        )}
        <button type="submit" className="btn btn-primary btn-sm" disabled={pending || !choice}>{pending ? "Saving…" : "Add listing"}</button>
        {state.error && <p className={styles.error} role="alert">{state.error}</p>}
        {state.ok && <p className={styles.saved} role="status">Added as live.</p>}
      </form>
    </details>
  );
}
