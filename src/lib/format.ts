const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** Relative time against an explicit "now" (pure; use <TimeAgo> in UI). */
export function timeAgoFrom(iso: string, now: number): string {
  const seconds = (new Date(iso).getTime() - now) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

/** Relative time against the request clock. Server-only use in dynamic (per-request) pages. */
export function timeAgo(iso: string): string {
  return timeAgoFrom(iso, Date.now());
}

/** "05:12:09" (or "2d 4h" when compact) until a moment `ms` away. */
export function formatCountdown(ms: number, compact = false): string {
  if (ms <= 0) return compact ? "ended" : "00:00:00";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (compact) return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m ${sec}s`;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d > 0 ? `${d}d ` : ""}${pad(h)}:${pad(m)}:${pad(sec)}`;
}

/** Milliseconds until an ISO time (server render helper). */
export function msUntil(iso: string): number {
  return new Date(iso).getTime() - Date.now();
}

/** True when the timestamp is older than `hours` (server-rendered, so "now" = request time). */
export function isOlderThan(iso: string, hours: number): boolean {
  return Date.now() - new Date(iso).getTime() > hours * 3_600_000;
}

export function formatMoney(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** URL-safe slug: "My App 2.0!" -> "my-app-2-0" */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

/** Today's date in UTC as YYYY-MM-DD (launch days are UTC-based). */
export function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}
