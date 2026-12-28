import type { KitReport, VisibilityReport } from "./checks";

/** The "what to do next" of the AI visibility report. Every step comes from an answer, a source or a gap we saw. */

export type Step = { id: string; level: "high" | "medium" | "low"; title: string; text: string; rows: string[] };

const times = (n: number) => `${n} ${n === 1 ? "answer" : "answers"}`;

export function growthPlan(page: KitReport, questions: string[], { engines, board, sites, wrong, total }: VisibilityReport): Step[] {
  const steps: Step[] = [];
  const asked = questions.map((q, i) => ({ q, places: engines.flatMap((e) => e.places[i] ?? []) })).filter((x) => x.places.length);
  const others = (x: (typeof asked)[number]) => [...new Set(x.places.flatMap((p) => p.names))].slice(0, 3).join(", ");

  const lost = asked.filter((x) => x.places.every((p) => !p.rank));
  if (lost.length) steps.push({
    id: "answer", level: "high", title: `Answer the ${lost.length === 1 ? "question" : `${lost.length} questions`} where AI leaves you out`,
    text: "Give each one its own page, or a clear section with the question as its heading. Answer it in the first two sentences, then add your price, who it is for and real proof.",
    rows: lost.map((x) => `${x.q} AI names ${others(x) || "others"}.`),
  });

  if (wrong.length) steps.push({ id: "address", level: "high", title: "Correct your address", text: "AI gave another website next to your name. Use the same name and address on your site, your social profiles and every listing.", rows: wrong });

  const rivals = board.filter((r) => !r.you);
  const rivalHosts = new Set(rivals.flatMap((r) => r.host ?? []));
  const open = sites.filter((s) => !rivalHosts.has(s.host)).slice(0, 5);
  if (open.length) steps.push({
    id: "listed", level: "high", title: "Get onto the sites AI reads",
    text: "The answers were based on these websites, and none of them belongs to a rival named here. Is it a directory or review site? Add your product and ask real customers for a review. Is it an article? Ask the writer to try yours.",
    rows: open.map((s) => `${s.host}, used in ${times(s.count)}`),
  });

  const gaps = page.items.filter((i) => i.status !== "pass").sort((a, b) => Number(b.status === "fail") - Number(a.status === "fail"));
  if (gaps.length) steps.push({
    id: "page", level: gaps[0].status === "fail" ? "high" : "medium", title: `Close the ${gaps.length === 1 ? "gap" : `${gaps.length} gaps`} on your own page`,
    text: "AI can only repeat what it can read. How to fix each one is under “What your page tells AI”.",
    rows: gaps.map((g) => g.label),
  });

  const best = (x: (typeof asked)[number]) => Math.min(...x.places.flatMap((p) => p.rank || []));
  const behind = asked.filter((x) => x.places.some((p) => p.rank) && best(x) > 1);
  if (behind.length) steps.push({
    id: "climb", level: "medium", title: "Move up where AI already knows you", text: "You are close here, so these are the quickest to improve. Read the reasons AI gives for the first name, and show on your page where you are as good or better. Only true claims.",
    rows: behind.map((x) => `${x.q} You are #${best(x)}, next to ${others(x) || "others"}.`),
  });

  if (rivals[0] && rivals[0].count > total.named) steps.push({
    id: "rival", level: "medium", title: `Find out why ${rivals[0].name} is named more`, text: `It is in ${times(rivals[0].count)}, you are in ${total.named}. Ask the assistant: “What are good alternatives to ${rivals[0].name}?” Buyers ask that too, and an honest comparison page on your site answers it.`, rows: [],
  });
  return steps;
}
