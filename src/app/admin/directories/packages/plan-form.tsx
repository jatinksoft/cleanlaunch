"use client";

import { startTransition, useActionState } from "react";
import { saveDirectoryPlan, type DirectoryPlanState } from "@/app/admin/actions";
import type { AdminDirectoryPlan } from "@/lib/directory-service";
import styles from "../directories.module.css";

/** Add or edit a "we submit for you" package. Limits mirror migration 0026; the server validates again. */
export function PlanForm({ plan }: { plan?: AdminDirectoryPlan }) {
  const [state, action, pending] = useActionState<DirectoryPlanState, FormData>(saveDirectoryPlan, {});
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault(); // dispatched by hand so fields survive a server error
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      {plan && <input type="hidden" name="id" value={plan.id} />}
      <div className={styles.grid}>
        <label>
          Name
          <input name="name" className="input" required minLength={2} maxLength={60} defaultValue={plan?.name} placeholder="Starter" />
        </label>
        <label>
          Price (₹)
          <input name="price" type="number" className="input" required min={1} max={1000000} step="0.01" defaultValue={plan ? plan.price_cents / 100 : undefined} placeholder="999" />
          <small>One-time, charged in INR</small>
        </label>
        <label>
          Directories
          <input name="directory_count" type="number" className="input" required min={0} max={500} defaultValue={plan?.directory_count ?? 25} />
          <small>The top ones by your order on the Directories page</small>
        </label>
        <label>
          Social profiles
          <input name="social_count" type="number" className="input" min={0} max={50} defaultValue={plan?.social_count ?? 0} />
          <small>Created on the maker&apos;s email, handed over. No passwords.</small>
        </label>
        <label>
          Backlinks
          <input name="backlink_count" type="number" className="input" min={0} max={200} defaultValue={plan?.backlink_count ?? 0} />
          <small>From your backlink sources below</small>
        </label>
        <label>
          Delivery (days)
          <input name="delivery_days" type="number" className="input" required min={1} max={90} defaultValue={plan?.delivery_days ?? 7} />
        </label>
        <label className={styles.wide}>
          Short description <small>optional, up to 200 characters</small>
          <input name="blurb" className="input" maxLength={200} defaultValue={plan?.blurb ?? ""} />
        </label>
        <label>
          Order
          <input name="sort_order" type="number" className="input" min={-999} max={999} defaultValue={plan?.sort_order ?? 0} />
          <small>Lower shows first</small>
        </label>
        <label className={styles.check}>
          <input name="is_active" type="checkbox" defaultChecked={plan?.is_active ?? false} />
          On sale (shown on /directories/autosubmit)
        </label>
      </div>
      <div className={styles.foot}>
        <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Saving…" : plan ? "Save package" : "Add package"}</button>
        {state.error && <span className={styles.err} role="alert">{state.error}</span>}
        {state.ok && <span className={styles.ok} role="status">{state.ok}</span>}
      </div>
    </form>
  );
}
