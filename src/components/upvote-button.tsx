"use client";

import { useOptimistic, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toggleUpvote } from "@/app/products/actions";
import { useViewer, viewerStore } from "@/components/viewer";
import { playChime } from "@/lib/chime";
import styles from "./upvote-button.module.css";

type Props = {
  productId: string;
  count: number;
  /** Omit on CDN-cached pages: the state then comes from the signed-in viewer. */
  upvoted?: boolean;
  isAuthed?: boolean;
  size?: "md" | "lg";
};

export function UpvoteButton({ productId, count, upvoted: upvotedProp, isAuthed: authedProp, size = "md" }: Props) {
  const viewer = useViewer();
  const upvoted = upvotedProp ?? viewer.upvoted.has(productId);
  // Unknown until the viewer loads: let the click through, the server answers "auth" if needed.
  const isAuthed = authedProp ?? (!viewer.ready || viewer.authed);
  // On cached pages the real vote state arrives with the viewer; voting before that could
  // act on a wrong "not voted yet" guess, so the button waits (a few ms after first paint).
  const known = upvotedProp !== undefined || viewer.ready;
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  // After a vote succeeds, the count prop is still the cached number until the board refreshes.
  // Keep our own result, tied to the count it was based on, so the button never jumps back:
  // as soon as the server sends a different count, that one wins.
  const [settled, setSettled] = useState<{ base: number; count: number; upvoted: boolean } | null>(null);
  const shown = settled && settled.base === count ? settled : { count, upvoted };
  const [optimistic, setOptimistic] = useOptimistic(
    { count: shown.count, upvoted: shown.upvoted },
    (state) => ({ upvoted: !state.upvoted, count: state.count + (state.upvoted ? -1 : 1) }),
  );

  function onClick(e: React.MouseEvent) {
    e.preventDefault(); // card may be wrapped in a link
    e.stopPropagation();
    if (!isAuthed) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    const next = !shown.upvoted;
    if (next) playChime("rise");
    startTransition(async () => {
      setOptimistic(null);
      const res = await toggleUpvote(productId, next);
      if (res.ok) {
        setSettled({ base: count, count: shown.count + (next ? 1 : -1), upvoted: next });
        viewerStore.setUpvoted(productId, next);
      }
      else if (res.error === "auth") router.push(`/login?next=${encodeURIComponent(pathname)}`);
      else if (res.error) {
        setNote(res.error);
        window.setTimeout(() => setNote(null), 3500);
      }
    });
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`${styles.btn} ${styles[size]}`}
      data-active={optimistic.upvoted}
      aria-pressed={optimistic.upvoted}
      aria-label={optimistic.upvoted ? `Remove upvote (${optimistic.count})` : `Upvote (${optimistic.count})`}
      disabled={pending || !known}
      data-note={note ?? undefined}
      title={note ?? undefined}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4 4 14h5v6h6v-6h5z" />
      </svg>
      <span>{optimistic.count}</span>
      {note && <span role="status" className={styles.note}>{note}</span>}
    </button>
  );
}
