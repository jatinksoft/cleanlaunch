"use client";

import { useEffect, useRef, useState } from "react";
import type { CheckName, CheckResponse, Closed, Reports } from "@/lib/tools/checks";

type State<K extends CheckName> = { status: "idle" | "loading" } | { status: "error"; error: string; field?: "you" | "rival"; closed?: Closed } | { status: "done"; report: Reports[K] };

/** Never throws, except when `signal` stops it. */
export async function fetchCheck<K extends CheckName>(check: K, params: Record<string, string>, signal?: AbortSignal): Promise<CheckResponse<K>> {
  try {
    const res = await fetch(`/api/tools/${check}?${new URLSearchParams(params)}`, { signal });
    return (await res.json()) as CheckResponse<K>;
  } catch (err) {
    if (signal?.aborted) throw err;
    return { ok: false, error: "We couldn't reach the checker. Check your connection and try again." };
  }
}

/** Runs one server check at a time; a newer run or leaving the page cancels the older one. */
export function useCheck<K extends CheckName>(check: K) {
  const [state, setState] = useState<State<K>>({ status: "idle" });
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function run(query: string, rival?: string) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setState({ status: "loading" });
    try {
      const body = await fetchCheck(check, { q: query.trim(), ...(rival === undefined ? {} : { rival: rival.trim() }) }, controller.signal);
      if (controller.signal.aborted) return;
      setState(body.ok ? { status: "done", report: body.report } : { status: "error", error: body.error, field: body.field, closed: body.closed });
    } catch {
      // stopped by a newer run or by leaving the page
    }
  }

  return { state, run };
}
