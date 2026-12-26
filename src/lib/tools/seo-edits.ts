/** Edited files of the SEO dashboard, kept in this browser only. */

const KEY = "cl:seo-edits:v1";
const MAX_SITES = 5;
export type Edits = Record<string, string>;

function readAll(): Record<string, unknown> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return typeof all === "object" && all !== null && !Array.isArray(all) ? (all as Record<string, unknown>) : {};
  } catch {
    return {}; // private mode, or a broken value
  }
}

export function loadEdits(host: string): Edits {
  const all = readAll();
  const mine = Object.hasOwn(all, host) ? all[host] : null;
  return typeof mine === "object" && mine !== null ? Object.fromEntries(Object.entries(mine).filter((e): e is [string, string] => typeof e[1] === "string")) : {};
}

/** Keeps the most recently edited sites. False when the browser can't store it. */
export function saveEdits(host: string, edits: Edits): boolean {
  const others = Object.entries(readAll()).filter(([k]) => k !== host).slice(-(MAX_SITES - 1));
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.keys(edits).length ? [...others, [host, edits]] : others)));
    return true;
  } catch {
    return false;
  }
}
