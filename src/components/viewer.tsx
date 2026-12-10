"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Who is looking at the page, on the client.
 *
 * Public pages are prerendered once and served from the CDN to everyone, so they cannot
 * contain per-user state. The header's streamed user section seeds this store (no extra
 * request), and per-user UI (upvote buttons, guest-only blocks) reads from it.
 */
export type Viewer = { ready: boolean; authed: boolean; id: string | null; admin: boolean; upvoted: ReadonlySet<string> };

const EMPTY: Viewer = { ready: false, authed: false, id: null, admin: false, upvoted: new Set() };
let state: Viewer = EMPTY;
const listeners = new Set<() => void>();

function emit(next: Viewer) {
  state = next;
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const viewerStore = {
  /** Record an upvote toggle so every button for that product agrees. */
  setUpvoted(productId: string, on: boolean) {
    const upvoted = new Set(state.upvoted);
    if (on) upvoted.add(productId);
    else upvoted.delete(productId);
    emit({ ...state, upvoted });
  },
};

export function useViewer(): Viewer {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}

/** Rendered by the header's streamed user section with this visitor's data. */
export function ViewerSeed({ id = null, admin = false, upvoted }: { id?: string | null; admin?: boolean; upvoted: string[] }) {
  const key = `${id}:${admin}:${upvoted.join(",")}`;
  useEffect(() => {
    emit({ ready: true, authed: !!id, id, admin, upvoted: new Set(upvoted) });
    // key captures both inputs; arrays from the server are new on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

/**
 * Content for signed-out visitors only. By default it is in the prerendered HTML (good for SEO) and
 * hides once we know the visitor is signed in; `defer` waits until we know, to avoid a flash.
 */
export function GuestOnly({ children, defer = false }: { children: React.ReactNode; defer?: boolean }) {
  const v = useViewer();
  if (v.ready) return v.authed ? null : children;
  return defer ? null : children;
}

/** Content for signed-in visitors only (appears once the header has loaded the session). */
export function MemberOnly({ children }: { children: React.ReactNode }) {
  return useViewer().authed ? children : null;
}

/**
 * Content for one user (their own comment's delete button, the maker's bar). UI only: every
 * action behind it re-checks ownership on the server and through RLS.
 */
export function OwnerOnly({ userId, children }: { userId: string; children: React.ReactNode }) {
  return useViewer().id === userId ? children : null;
}
