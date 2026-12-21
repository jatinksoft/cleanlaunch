"use client";

import { useSyncExternalStore } from "react";
import { SLUG_RE } from "@/lib/directories";
import { createClient } from "@/lib/supabase/client";
import { clearSubmissions, importSubmissions, setSubmission } from "./actions";

/**
 * Directory progress on the client.
 * - Guests: kept in localStorage, never sent anywhere.
 * - Signed in: read from the account (RLS: own rows), written through server actions. Guest progress
 *   is moved into the account once, on first load after sign-in.
 * The launch kit always stays in this browser.
 * Anything read back from storage is untrusted: bad slugs, statuses and overlong strings are dropped.
 */

export type Status = "submitted" | "live";
export type Entry = { status: Status; listingUrl?: string; checkedAt?: string };
export type Kit = { name: string; url: string; tagline: string; description: string };
type State = { status: Readonly<Partial<Record<string, Entry>>>; kit: Kit; mode: "local" | "account"; error: string | null };

export const KIT_LIMITS: Record<keyof Kit, number> = { name: 60, url: 200, tagline: 60, description: 260 };

const KEY = "cl:directories:v1";
const EMPTY_KIT: Kit = { name: "", url: "", tagline: "", description: "" };
const EMPTY: State = { status: {}, kit: EMPTY_KIT, mode: "local", error: null };

let cache: State | null = null;
const listeners = new Set<() => void>();

function parseLocal(raw: string | null): Pick<State, "status" | "kit"> {
  const out = { status: {} as Record<string, Entry>, kit: { ...EMPTY_KIT } };
  if (!raw) return out;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return out;
    const { status, kit } = data as { status?: unknown; kit?: unknown };
    if (status && typeof status === "object") {
      for (const [slug, value] of Object.entries(status).slice(0, 1000)) {
        if (SLUG_RE.test(slug) && slug.length <= 60 && (value === "submitted" || value === "live")) out.status[slug] = { status: value };
      }
    }
    if (kit && typeof kit === "object") {
      for (const field of Object.keys(KIT_LIMITS) as (keyof Kit)[]) {
        const value = (kit as Record<string, unknown>)[field];
        if (typeof value === "string") out.kit[field] = value.slice(0, KIT_LIMITS[field]);
      }
    }
  } catch {
    // corrupt JSON: start fresh
  }
  return out;
}

function read(): State {
  if (cache) return cache;
  let local = { status: {}, kit: EMPTY_KIT } as Pick<State, "status" | "kit">;
  try {
    local = parseLocal(window.localStorage.getItem(KEY));
  } catch {
    // storage blocked (private mode, policy): work in memory only
  }
  cache = { ...EMPTY, ...local };
  return cache;
}

/** Persist what belongs in this browser: the kit always, statuses only for guests. */
function persist(state: State) {
  try {
    const raw = window.localStorage.getItem(KEY);
    const keepStatus = state.mode === "local" ? state.status : {};
    const status = Object.fromEntries(Object.entries(keepStatus).filter(([, e]) => e).map(([s, e]) => [s, e!.status]));
    const next = JSON.stringify({ status, kit: state.kit });
    if (raw !== next) window.localStorage.setItem(KEY, next);
  } catch {
    // full or blocked storage: keep the in-memory copy for this visit
  }
}

function set(next: State, save = true) {
  cache = next;
  if (save) persist(next);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    const local = parseLocal(e.newValue);
    const s = read();
    set({ ...s, kit: local.kit, status: s.mode === "local" ? local.status : s.status }, false);
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Before hydration (and on the server) everything reads as empty, so markup matches. */
export function useDirectoryState(): State {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

let loading: Promise<void> | null = null;

/** Switch to the signed-in account: import guest progress once, then load the account's rows. */
export function syncAccount(authed: boolean) {
  const s = read();
  if (!authed) {
    if (s.mode === "account") set({ ...s, mode: "local", status: parseLocal(safeGet()).status }, false);
    return;
  }
  if (s.mode === "account" || loading) return;
  loading = (async () => {
    try {
      const guest = Object.entries(read().status).filter(([, e]) => e).map(([slug, e]) => [slug, e!.status] as [string, Status]);
      if (guest.length) await importSubmissions(guest);
      // The board is the maker's own checklist (product_id null): only those rows can be toggled or
      // reset from here. Per-product rows (since 0031) live on the dashboard's backlinks page.
      const query = () => createClient().from("directory_submissions").select("status, listing_url, checked_at, directories(slug)");
      let { data, error } = await query().is("product_id", null).limit(1000);
      if (error?.code === "42703") ({ data, error } = await query().limit(1000)); // before 0031: no product_id yet
      if (error) throw error;
      const status: Record<string, Entry> = {};
      for (const row of (data ?? []) as unknown as { status: Status; listing_url: string | null; checked_at: string | null; directories: { slug: string } | null }[]) {
        const slug = row.directories?.slug;
        if (slug) status[slug] = { status: row.status, listingUrl: row.listing_url ?? undefined, checkedAt: row.checked_at ?? undefined };
      }
      set({ ...read(), mode: "account", status, error: null }); // persist() drops guest statuses now they are in the account
    } catch {
      set({ ...read(), error: "Could not load your saved progress. Showing this browser's copy." }, false);
    } finally {
      loading = null;
    }
  })();
}

function safeGet() {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

const NEXT: Record<"todo" | Status, Status | null> = { todo: "submitted", submitted: "live", live: null };

export async function cycleStatus(slug: string) {
  const before = read();
  const next = NEXT[before.status[slug]?.status ?? "todo"];
  const status = { ...before.status };
  if (next) status[slug] = { ...status[slug], status: next };
  else delete status[slug];
  set({ ...before, status, error: null }); // optimistic

  if (before.mode !== "account") return;
  const res = await setSubmission(slug, next);
  if (res.error) {
    const restored = { ...read().status };
    if (before.status[slug]) restored[slug] = before.status[slug];
    else delete restored[slug];
    set({ ...read(), status: restored, error: res.error }, false);
  }
}

/** After a server-side live check: reflect what the server saved. */
export function applyCheck(slug: string, found: boolean, listingUrl: string) {
  const s = read();
  const prev = s.status[slug];
  set({ ...s, status: { ...s.status, [slug]: { status: found ? "live" : (prev?.status ?? "submitted"), listingUrl, checkedAt: new Date().toISOString() } } }, false);
}

export function setKitField(field: keyof Kit, value: string) {
  const s = read();
  set({ ...s, kit: { ...s.kit, [field]: value.slice(0, KIT_LIMITS[field]) } });
}

export async function resetProgress() {
  const before = read();
  set({ ...before, status: {}, error: null });
  if (before.mode !== "account") return;
  const res = await clearSubmissions();
  if (res.error) set({ ...read(), status: before.status, error: res.error }, false);
}
