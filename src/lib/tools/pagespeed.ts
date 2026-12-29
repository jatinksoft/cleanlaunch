import type { CheckStatus, GoogleScores, SpeedReport } from "./checks";

/** Turns an answer of Google's PageSpeed Insights API into the few facts we show. Pure; every field may be missing. */

type Audit = { title?: string; score?: number | null; scoreDisplayMode?: string; displayValue?: string; metricSavings?: Record<string, number>; details?: { overallSavingsMs?: number } };
type Category = { score?: number | null; auditRefs?: { id: string; weight?: number }[] };
type Field = { percentile?: number; category?: string };
export type PageSpeedAnswer = {
  loadingExperience?: { metrics?: Record<string, Field>; origin_fallback?: boolean };
  lighthouseResult?: { finalDisplayedUrl?: string; runtimeError?: { code?: string }; categories?: Record<string, Category | undefined>; audits?: Record<string, Audit | undefined> };
};

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const REAL = [
  ["LARGEST_CONTENTFUL_PAINT_MS", "Main content appears", seconds],
  ["INTERACTION_TO_NEXT_PAINT", "Reacts to a tap", (n: number) => `${Math.round(n)} ms`],
  ["CUMULATIVE_LAYOUT_SHIFT_SCORE", "Page jumps around", (n: number) => (n / 100).toFixed(2)],
] as const;
const LAB = [["largest-contentful-paint", "Main content appears"], ["total-blocking-time", "Blocked while loading"], ["cumulative-layout-shift", "Page jumps around"]] as const;
// Old measurements that no longer count in the score. They are results, not something to fix.
const MEASURED = new Set(["interactive", "max-potential-fid", "first-meaningful-paint"]);
const SPEED: Record<string, CheckStatus> = { FAST: "pass", AVERAGE: "warn", SLOW: "fail" };
export const grade = (score: number): CheckStatus => (score >= 0.9 ? "pass" : score >= 0.5 ? "warn" : "fail");
const clean = (s: string | undefined) => (s ?? "").replace(/[`\u00a0]/g, (c) => (c === "`" ? "" : " ")).slice(0, 200);

/** Null when Google couldn't measure the page. */
export function readScores({ lighthouseResult: { categories, runtimeError } = {} }: PageSpeedAnswer): GoogleScores | null {
  const of = (id: string) => { const s = categories?.[id]?.score; return typeof s === "number" ? Math.round(s * 100) : undefined; };
  const performance = of("performance");
  if (performance === undefined || (runtimeError?.code && runtimeError.code !== "NO_ERROR")) return null;
  return { performance, accessibility: of("accessibility"), practices: of("best-practices"), seo: of("seo") };
}

/** `answer` is the mobile test. */
export function readPageSpeed(answer: PageSpeedAnswer, desktop: GoogleScores | null, url: string): SpeedReport | null {
  const { categories, audits = {} } = answer.lighthouseResult ?? {};
  const mobile = readScores(answer);
  if (!mobile) return null;

  const metrics = answer.loadingExperience?.metrics ?? {};
  const real = REAL.flatMap(([key, label, show]) => {
    const m = metrics[key];
    const status = SPEED[m?.category ?? ""];
    return status && typeof m?.percentile === "number" ? [{ label, value: show(m.percentile), status }] : [];
  });
  const lab = LAB.flatMap(([id, label]) => {
    const a = audits[id];
    return a?.displayValue && typeof a.score === "number" ? [{ label, value: clean(a.displayValue), status: grade(a.score) }] : [];
  });
  /** The audits of a category that didn't pass. Ones that only inform have no score. */
  const failed = (c: Category | undefined) => (c?.auditRefs ?? []).flatMap(({ id, weight = 0 }) => {
    const a = audits[id];
    return a?.title && typeof a.score === "number" && a.score < 0.9 && !["informative", "notApplicable", "manual", "error"].includes(a.scoreDisplayMode ?? "") ? [{ id, a, weight }] : [];
  });
  const saves = (a: Audit) => a.details?.overallSavingsMs ?? Math.max(0, ...Object.entries(a.metricSavings ?? {}).filter(([k]) => k !== "CLS").map(([, v]) => v));
  const fix = ({ a }: { a: Audit }) => ({ title: clean(a.title), detail: clean(a.displayValue) });
  return {
    url,
    mobile,
    desktop: desktop ?? undefined,
    real: real.length ? { wholeSite: answer.loadingExperience?.origin_fallback === true, metrics: real } : undefined,
    lab,
    // Audits with a weight are the measurements above, not something to fix. Without a number they are charts for experts.
    fixes: failed(categories?.performance).filter((x) => !x.weight && x.a.displayValue && !MEASURED.has(x.id)).sort((x, y) => saves(y.a) - saves(x.a) || (x.a.score ?? 0) - (y.a.score ?? 0)).slice(0, 6).map(fix),
    seoFixes: failed(categories?.seo).slice(0, 6).map(fix),
  };
}
