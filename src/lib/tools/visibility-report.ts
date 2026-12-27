import { toWebUrl, type Rival, type Tally, type VisibilityReport } from "./checks";
import { END, MAX_ANSWER, type VisibilityRequest } from "./visibility";

/** Reads pasted AI answers and counts who is named. Runs on the server only, so a paid result can't be worked out from our own script. */

export type Brand = { name: string; host: string };
export type Pick = { name: string; host?: string };
export type Answer = { question: number; picks: Pick[]; sources: string[] };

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
/** Average over the answers: 100 when always named first, 0 when never named. */
export function tally(answers: Answer[], brand: Brand): Tally {
  const ranks = answers.map((a) => rankOf(a, brand));
  const points = ranks.reduce((sum, r) => sum + (POINTS[r] ?? 20), 0);
  return { score: ranks.length ? Math.round(points / ranks.length) : 0, named: ranks.filter(Boolean).length, asked: ranks.length };
}

/** Every product named, most often first. */
export function leaderboard(answers: Answer[], brand: Brand): Rival[] {
  const picks = answers.flatMap((a) => a.picks.map((p, i) => ({ ...p, first: i === 0, answer: a })));
  // One assistant may give the website and another only the name: count them as one product.
  const hosts = new Map(picks.flatMap((p) => (p.host ? [[plain(p.name), p.host] as const] : [])));
  const board = new Map<string, Rival & { last?: Answer }>();
  for (const p of picks) {
    const you = isBrand(p, brand);
    const host = p.host ?? hosts.get(plain(p.name));
    const key = you ? "\0you" : host ?? plain(p.name);
    const row = board.get(key) ?? { name: you ? brand.name : p.name, host: you ? bare(brand.host) : host, you, count: 0, first: 0, questions: [] };
    // Named twice in one answer, once with and once without its website, is still one answer.
    if (row.last !== p.answer) row.count += 1;
    row.last = p.answer;
    if (!row.questions.includes(p.answer.question)) row.questions.push(p.answer.question);
    row.first += p.first ? 1 : 0;
    board.set(key, row);
  }
  return [...board.values()].map(({ name, host, you, count, first, questions }) => ({ name, host, you, count, first, questions: questions.sort((a, b) => a - b) })).sort((a, b) => b.count - a.count || b.first - a.first || a.name.localeCompare(b.name));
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

export function visibilityReport({ name, host, questions, runs }: VisibilityRequest): VisibilityReport {
  const brand: Brand = { name, host };
  const read = (raw: string) => parseAnswers(raw, questions) ?? [];
  const latest = runs.map((r) => read(r.latest.raw));
  const engines = runs.map(({ engine, latest: { at }, first }, n) => {
    const answers = latest[n];
    return {
      engine, at, ...tally(answers, brand),
      before: first ? { at: first.at, ...tally(read(first.raw), brand) } : undefined,
      places: Array.from({ length: questions }, (_, i) => {
        const a = answers.find((x) => x.question === i);
        return a ? { rank: rankOf(a, brand), names: a.picks.filter((p) => !isBrand(p, brand)).slice(0, 3).map((p) => p.name) } : null;
      }),
    };
  });
  const answers = latest.flat();
  const board = leaderboard(answers, brand);
  const sites = sourceSites(answers, brand);
  return {
    total: tally(answers, brand),
    engines,
    board: board.slice(0, 10),
    sites: sites.slice(0, 10),
    wrong: wrongSites(answers, brand).slice(0, 3),
    rivalCount: board.filter((r) => !r.you).length,
    siteCount: sites.length,
  };
}
