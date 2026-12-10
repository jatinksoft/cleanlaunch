/** ISO-8601 week helpers (weeks start Monday, UTC). "2026-W49" style ids. */

export function isoWeekOf(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day); // Thursday decides the year
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export const currentWeek = () => isoWeekOf(new Date());

export function isValidWeek(w: unknown): w is string {
  return typeof w === "string" && /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(w);
}

/** Monday 00:00 UTC of an ISO week. */
export function weekStart(week: string): Date {
  const [y, w] = week.split("-W").map(Number);
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() || 7) - 1) + (w - 1) * 7);
  return monday;
}

export function shiftWeek(week: string, by: number): string {
  const d = weekStart(week);
  d.setUTCDate(d.getUTCDate() + by * 7);
  return isoWeekOf(d);
}

/** [from, to] as YYYY-MM-DD, inclusive (Mon..Sun). */
export function weekRange(week: string): [string, string] {
  const s = weekStart(week);
  const e = new Date(s);
  e.setUTCDate(s.getUTCDate() + 6);
  return [s.toISOString().slice(0, 10), e.toISOString().slice(0, 10)];
}

/** "Week 49", or "Week 49, 2026" with `withYear` (history such as awards). Pure: no clock, so it is safe in prerendered UI. */
export function weekLabel(week: string, withYear = false): string {
  const [y, w] = week.split("-W");
  return withYear ? `Week ${Number(w)}, ${y}` : `Week ${Number(w)}`;
}

/** "Dec 1 – Dec 7" */
export function weekDates(week: string): string {
  const [a, b] = weekRange(week);
  const f = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${f(a)} – ${f(b)}`;
}

/** When the given week's board closes (next Monday 00:00 UTC). */
export function weekEndsAt(week: string): string {
  const d = weekStart(week);
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString();
}
