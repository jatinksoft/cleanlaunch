import { scoreOf, type CheckItem, type CheckStatus, type KitReport } from "./checks";

/** Two AI SEO kit reports side by side. Pure: both reports come from the same check, so every row exists in both. */

/** Question rows carry the product's name in their label; a shared table needs a neutral one. */
const LABELS: Record<string, string> = {
  who: "Who is it for?",
  price: "What does it cost?",
  does: "What can it do?",
  start: "How do I start?",
  compare: "How is it different?",
  proof: "Do people trust it?",
};
const RANK: Record<CheckStatus, number> = { fail: 0, warn: 1, pass: 2 };

export type BattleRow = { id: string; group: string; label: string; you: CheckItem; rival: CheckItem };

export function compareKits(you: KitReport, rival: KitReport) {
  const theirs = new Map(rival.items.map((i) => [i.id, i]));
  const rows: BattleRow[] = you.items.flatMap((mine) => {
    const other = theirs.get(mine.id);
    return other ? [{ id: mine.id, group: mine.group, label: LABELS[mine.id] ?? mine.label, you: mine, rival: other }] : [];
  });
  const behind = rows.filter((r) => RANK[r.you.status] < RANK[r.rival.status]);
  const ahead = rows.filter((r) => RANK[r.you.status] > RANK[r.rival.status]);
  const fixed = new Set(behind.map((r) => r.id));
  return {
    rows,
    behind,
    ahead,
    result: you.score > rival.score ? ("win" as const) : you.score < rival.score ? ("lose" as const) : ("draw" as const),
    /** Your score once every point where the other site leads is fixed. */
    scoreAfter: scoreOf(you.items.map((i) => (fixed.has(i.id) ? { ...i, status: "pass" } : i))),
  };
}
