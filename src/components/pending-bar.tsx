"use client";

import { useLinkStatus } from "next/link";
import styles from "./pending-bar.module.css";

/**
 * Put inside a <Link>. While that link's navigation is pending, a thin progress
 * bar shows at the top of the window. Always rendered (fixed position) so it
 * never shifts layout; fades in after a short delay so fast navigations stay quiet.
 */
export function PendingBar() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={styles.bar} data-pending={pending || undefined} />;
}
