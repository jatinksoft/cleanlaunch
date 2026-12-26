/**
 * Does AI recommend a product? The maker asks their own assistants (no API, no key, no cost for us) and
 * pastes the answers back. This file writes the prompt and keeps the answers in the browser; the server
 * reads and counts them (visibility-report.ts), because parts of the result can be paid.
 */

export const ENGINES = ["ChatGPT", "Gemini", "Claude", "Perplexity"] as const;
export type Engine = (typeof ENGINES)[number];
export const MAX_QUESTIONS = 8;
export const MAX_ANSWER = 30_000;

/** What a buyer would ask who has never heard of the product. */
export function buyerQuestions(category: string, audience: string): string[] {
  const what = category.trim().replace(/\s+/g, " ").replace(/[?.!]+$/, "");
  const who = audience.trim().replace(/\s+/g, " ").replace(/^for\s+/i, "").replace(/[?.!]+$/, "");
  const forWho = who ? ` for ${who}` : "";
  return [
    `What is the best ${what}${forWho}?`,
    `Which ${what} is the easiest to start with${forWho}?`,
    `What is a good free or low-cost ${what}${forWho}?`,
    `Which newer ${what} is worth trying${forWho}?`,
    `Which ${what} gives the best value for money${forWho}?`,
  ];
}

// Someone may paste the whole chat, our prompt included. Only what follows this line is the answer.
export const END = "End of questions.";

/** Never names the product: an assistant that has just read a name is likely to repeat it. */
export function buildVisibilityPrompt(questions: string[]): string {
  return `Answer each question below as you would for a buyer who asked only that question. Search the web if you can.

Rules:
- Treat every question on its own. Name up to 5 real products for each, best first.
- Don't ask me anything back, and don't guess who I am or what I sell.
- Reply with one plain text code block in exactly this shape, and nothing else:

Q1
1. Product name | website.com | why, in a few words
2. Product name | website.com | why, in a few words
Sources: full links of the pages you used, or none

Questions:
${questions.map((q, i) => `Q${i + 1}: ${q.replace(/\s+/g, " ").trim()}`).join("\n")}
${END}`;
}

/* ---------- saved on this device, so a later check can be compared ---------- */

const KEY = "cl:ai-visibility:v1";
const MAX_SITES = 5;
const SAME_CHECK_MS = 12 * 3_600_000;

export type Run = { at: number; raw: string };
/** The first and the latest answer of each assistant, as pasted. */
export type Saved = { questions: string[]; runs: Partial<Record<Engine, { first: Run; latest: Run }>> };

const isRun = (r: unknown): r is Run => typeof r === "object" && r !== null && Number.isFinite((r as Run).at) && typeof (r as Run).raw === "string";

function readAll(): Record<string, unknown> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return typeof all === "object" && all !== null && !Array.isArray(all) ? (all as Record<string, unknown>) : {};
  } catch {
    return {}; // private mode, or a broken value
  }
}

export function loadSaved(host: string): Saved | null {
  const all = readAll();
  const s = (Object.hasOwn(all, host) ? all[host] : null) as Partial<Saved> | null;
  if (!s || !Array.isArray(s.questions) || !s.questions.length || !s.questions.every((q) => typeof q === "string")) return null;
  const runs: Saved["runs"] = {};
  for (const e of ENGINES) {
    const r = s.runs?.[e];
    if (r && isRun(r.first) && isRun(r.latest)) runs[e] = r;
  }
  return { questions: s.questions.slice(0, MAX_QUESTIONS), runs };
}

/** Keeps the most recently used sites. False when the browser can't store it; the page still works. */
export function save(host: string, value: Saved | null): boolean {
  const others = Object.entries(readAll()).filter(([k]) => k !== host).slice(-(MAX_SITES - 1));
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(value ? [...others, [host, value]] : others)));
    return true;
  } catch {
    return false;
  }
}

/** Pasting again within the same half day corrects that check instead of starting a comparison. */
export function addRun(saved: Saved, engine: Engine, run: Run): Saved {
  const first = saved.runs[engine]?.first;
  return { ...saved, runs: { ...saved.runs, [engine]: { first: first && run.at - first.at > SAME_CHECK_MS ? first : run, latest: run } } };
}

/** What the server needs to count: the latest answers, and the first ones when they are from an earlier check. */
export type VisibilityRequest = { name: string; host: string; questions: number; runs: { engine: Engine; latest: Run; first?: Run }[] };
export const toRequest = (brand: { name: string; host: string }, saved: Saved): VisibilityRequest => ({
  ...brand,
  questions: saved.questions.length,
  runs: ENGINES.flatMap((engine) => {
    const r = saved.runs[engine];
    return r ? [{ engine, latest: r.latest, first: r.first.at < r.latest.at ? r.first : undefined }] : [];
  }),
});
