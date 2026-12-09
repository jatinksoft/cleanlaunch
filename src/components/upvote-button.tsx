"use client";

import { useOptimistic, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toggleUpvote } from "@/app/products/actions";
import styles from "./upvote-button.module.css";

type Props = {
  productId: string;
  count: number;
  upvoted: boolean;
  isAuthed: boolean;
  size?: "md" | "lg";
};

export function UpvoteButton({ productId, count, upvoted, isAuthed, size = "md" }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(
    { count, upvoted },
    (state) => ({ upvoted: !state.upvoted, count: state.count + (state.upvoted ? -1 : 1) }),
  );

  function onClick(e: React.MouseEvent) {
    e.preventDefault(); // card may be wrapped in a link
    e.stopPropagation();
    if (!isAuthed) {
      router.push(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    startTransition(async () => {
      setOptimistic(null);
      const res = await toggleUpvote(productId);
      if (!res.ok && res.error === "auth") router.push(`/login?next=${encodeURIComponent(pathname)}`);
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
      disabled={pending}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4 4 14h5v6h6v-6h5z" />
      </svg>
      <span>{optimistic.count}</span>
    </button>
  );
}
