import { toWebUrl } from "./checks";

/**
 * Does AI recommend a product? The maker asks their own assistants (no API, no key, no cost for us) and
 * pastes the answers back; this file writes the prompt, reads the answers and does the counting.
 */

export const ENGINES = ["ChatGPT", "Gemini", "Claude", "Perplexity"] as const;
export type Engine = (typeof ENGINES)[number];
export const MAX_QUESTIONS = 8;
export const MAX_ANSWER = 30_000;

export type Brand = { name: string; host: string };
export type Pick = { name: string; host?: string };
export type Answer = { question: number; picks: Pick[]; sources: string[] };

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
const END = "End of questions.";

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

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");
const plain = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** "1. **Acme** (acme.com)" → "Acme" */
const cleanName = (s: string) => s.replace(/^\s*(?:[-*•]\s+|\d{1,2}[.)]\s*)/, "").replace(/\]\([^)]*\)|\([^)]*\)|\[\d+\]|[*_`[\]]/g, "").trim().slice(0, 80);

function hostIn(cell: string): string | undefined {
  const found = /(?:[\p{L}\p{N}-]{1,63}\.)+\p{L}{2,24}/u.exec(cell.slice(0, 300))?.[0];
  const url = found && toWebUrl(found);
  return url ? bare(url.hostname) : undefined;
}

function linksIn(line: string): string[] {
  return (line.match(/https?:\/\/[^\s<>()[\]|"'`]{3,500}/g) ?? []).flatMap((raw) => {
    const url = toWebUrl(raw.replace(/[.,;:]+$/, ""));
    if (!url) return [];
    for (const key of [...url.searchParams.keys()]) if (key.startsWith("utm_")) url.searchParams.delete(key);
    return [url.toString()];
  });
}

/**
 * Read a pasted answer: untrusted text, read line by line. A question without a single product line is left
 * out rather than counted as "not named", because then the assistant ignored the format. Null = nothing readable.
 */
export function parseAnswers(raw: string, questions: number): Answer[] | null {
  const text = raw.slice(0, MAX_ANSWER);
  const answers = new Map<number, Answer>();
  let now: Answer | null = null;
  let inSources = false;
  for (const line of text.slice(text.includes(END) ? text.lastIndexOf(END) + END.length : 0).split(/\r?\n/)) {
    const head = /^[^\p{L}\p{N}]{0,12}Q(?:uestion)?\s{0,3}(\d{1,2})(?!\p{N})/iu.exec(line);
    if (head) {
      const question = Number(head[1]) - 1;
      inSources = false;
      now = question >= 0 && question < questions && !answers.has(question) ? { question, picks: [], sources: [] } : null;
      if (now) answers.set(question, now);
      continue;
    }
    if (!now) continue;
    if (/^[^\p{L}\p{N}]{0,12}sources?\b/iu.test(line)) inSources = true;
    if (inSources) {
      now.sources.push(...linksIn(line));
      continue;
    }
    const cells = line.slice(0, 1000).split("|").map((c) => c.trim()).filter(Boolean);
    if (/^#?\d{1,2}[.)]?$/.test(cells[0] ?? "")) cells.shift(); // a table with a rank column
    if (cells.length < 2 || now.picks.length >= 10) continue;
    const name = cleanName(cells[0]);
    if (!plain(name) || /^(product|product name|name|rank)$/i.test(name)) continue;
    const pick: Pick = { name, host: hostIn(cells[1]) };
    if (!now.picks.some((p) => (p.host && p.host === pick.host) || plain(p.name) === plain(name))) now.picks.push(pick);
  }
  const read = [...answers.values()].filter((a) => a.picks.length).map((a) => ({ ...a, sources: [...new Set(a.sources)].slice(0, 20) }));
  return read.length ? read.sort((a, b) => a.question - b.question) : null;
}

const sameName = (p: Pick, b: Brand) => plain(p.name) === plain(b.name) || plain(p.name) === plain(bare(b.host));
/** The website decides when there is one: two products can share a name. */
const isBrand = (p: Pick, b: Brand) => (p.host ? p.host === bare(b.host) || p.host.endsWith(`.${bare(b.host)}`) : sameName(p, b));

/** 1 = named first, 0 = not named. */
export const rankOf = (a: Answer, b: Brand) => a.picks.findIndex((p) => isBrand(p, b)) + 1;

const POINTS = [0, 100, 80, 60, 45, 30];
export type Tally = { score: number; named: number; asked: number };

/** Average over the answers: 100 when always named first, 0 when never named. */
export function tally(answers: Answer[], brand: Brand): Tally {
  const ranks = answers.map((a) => rankOf(a, brand));
  const points = ranks.reduce((sum, r) => sum + (POINTS[r] ?? 20), 0);
  return { score: ranks.length ? Math.round(points / ranks.length) : 0, named: ranks.filter(Boolean).length, asked: ranks.length };
}

export type Rival = { name: string; host?: string; you: boolean; count: number; first: number };

/** Every product named, most often first. */
export function leaderboard(answers: Answer[], brand: Brand): Rival[] {
  const picks = answers.flatMap((a) => a.picks.map((p, i) => ({ ...p, first: i === 0 })));
  // One assistant may give the website and another only the name: count them as one product.
  const hosts = new Map(picks.flatMap((p) => (p.host ? [[plain(p.name), p.host] as const] : [])));
  const board = new Map<string, Rival>();
  for (const p of picks) {
    const you = isBrand(p, brand);
    const host = p.host ?? hosts.get(plain(p.name));
    const key = you ? "\0you" : host ?? plain(p.name);
    const row = board.get(key) ?? { name: you ? brand.name : p.name, host: you ? bare(brand.host) : host, you, count: 0, first: 0 };
    row.count += 1;
    row.first += p.first ? 1 : 0;
    board.set(key, row);
  }
  return [...board.values()].sort((a, b) => b.count - a.count || b.first - a.first || a.name.localeCompare(b.name));
}

/** Websites the answers were based on, most used first, without the product's own. */
export function sourceSites(answers: Answer[], brand: Brand): { host: string; url: string; count: number }[] {
  const sites = new Map<string, { host: string; url: string; count: number }>();
  for (const a of answers) {
    const seen = new Set<string>(); // several pages of one site in one answer count once
    for (const url of a.sources) {
      const host = bare(new URL(url).hostname);
      if (seen.has(host) || host === bare(brand.host) || host.endsWith(`.${bare(brand.host)}`)) continue;
      seen.add(host);
      const row = sites.get(host) ?? { host, url, count: 0 };
      row.count += 1;
      sites.set(host, row);
    }
  }
  return [...sites.values()].sort((a, b) => b.count - a.count || a.host.localeCompare(b.host));
}

/** Addresses given next to the product's name that are not its own: another product, or a mistake to correct. */
export const wrongSites = (answers: Answer[], brand: Brand) =>
  [...new Set(answers.flatMap((a) => a.picks.filter((p) => p.host && !isBrand(p, brand) && sameName(p, brand)).map((p) => p.host as string)))];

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
