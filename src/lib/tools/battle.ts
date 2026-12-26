import { scoreOf, type BattleReport, type BattleRow, type CheckStatus, type KitReport } from "./checks";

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

const side = ({ url, checked, host, score, english }: KitReport) => ({ url, checked, host, score, english });

export function compareKits(you: KitReport, rival: KitReport): BattleReport {
  const theirs = new Map(rival.items.map((i) => [i.id, i]));
  const rows: BattleRow[] = you.items.flatMap((mine) => {
    const other = theirs.get(mine.id);
    return other ? [{ id: mine.id, group: mine.group, label: LABELS[mine.id] ?? mine.label, you: mine, rival: { ...other, fix: undefined } }] : [];
  });
  const behind = rows.filter((r) => RANK[r.you.status] < RANK[r.rival.status]);
  const ahead = rows.filter((r) => RANK[r.you.status] > RANK[r.rival.status]);
  const fixed = new Set(behind.map((r) => r.id));
  return {
    you: side(you),
    rival: side(rival),
    total: rows.length,
    aheadCount: ahead.length,
    behindCount: behind.length,
    rows,
    behind,
    result: you.score > rival.score ? ("win" as const) : you.score < rival.score ? ("lose" as const) : ("draw" as const),
    /** Your score once every point where the other site leads is fixed. */
    scoreAfter: scoreOf(you.items.map((i) => (fixed.has(i.id) ? { ...i, status: "pass" } : i))),
  };
}
