"use client";

import { useSyncExternalStore } from "react";

/**
 * Shared client clocks. One interval per resolution for the whole page, however many components read it.
 * The server snapshot is 0, so prerendered HTML never depends on the request time (CDN-safe) and
 * hydration never mismatches; live values start right after hydration.
 */
const clocks = new Map<number, { listeners: Set<() => void>; id: ReturnType<typeof setInterval> | null }>();

function subscribeTo(stepMs: number) {
  return (onTick: () => void) => {
    let clock = clocks.get(stepMs);
    if (!clock) clocks.set(stepMs, (clock = { listeners: new Set(), id: null }));
    clock.listeners.add(onTick);
    if (!clock.id) {
      const c = clock;
      c.id = setInterval(() => c.listeners.forEach((l) => l()), stepMs);
    }
    return () => {
      clock.listeners.delete(onTick);
      if (clock.listeners.size === 0 && clock.id) {
        clearInterval(clock.id);
        clock.id = null;
      }
    };
  };
}

const subscribers = new Map<number, (onTick: () => void) => () => void>();
const serverNow = () => 0;

/** Current time in ms, rounded down to `stepMs` (0 on the server and during hydration). */
export function useNow(stepMs = 1000): number {
  let subscribe = subscribers.get(stepMs);
  if (!subscribe) subscribers.set(stepMs, (subscribe = subscribeTo(stepMs)));
  return useSyncExternalStore(subscribe, () => Math.floor(Date.now() / stepMs) * stepMs, serverNow);
}
