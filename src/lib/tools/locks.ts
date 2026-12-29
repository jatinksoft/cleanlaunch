import type { BattleReport, CheckItem, KitReport, Locked, PackReport, SeoReport, SiteReport, VisibilityReport } from "./checks";
import { previewOf } from "./seo-report";

/**
 * What a visitor gets who isn't logged in, or hasn't paid for a paid tool. Each function builds a new object from
 * the free parts, so a field that is added to a report later stays private until someone lists it here. Nothing
 * locked may reach the browser: the blur on the page covers placeholder bars only.
 */

/** What opens it: an account or a payment. */
export type LockedFor = Pick<Locked, "price" | "login" | "monthly">;

const FREE_FIXES = 3;
const FREE_POINTS = 5;

const openFirst = (items: CheckItem[]) => items.filter((i) => i.status !== "pass").sort((a, b) => Number(b.status === "fail") - Number(a.status === "fail"));
const countOf = (items: CheckItem[]) => ({ fail: items.filter((i) => i.status === "fail").length, warn: items.filter((i) => i.status === "warn").length, pass: items.filter((i) => i.status === "pass").length });
const lockItems = (all: CheckItem[], how: LockedFor): { items: CheckItem[]; locked: Locked } => {
  const items = openFirst(all).slice(0, FREE_FIXES);
  return { items, locked: { ...how, hidden: all.length - items.length, counts: countOf(all) } };
};

export const lockSite = (r: SiteReport, how: LockedFor): SiteReport => ({ url: r.url, score: r.score, ...lockItems(r.items, how) });

export const lockKit = (r: KitReport, how: LockedFor): KitReport => ({
  url: r.url, checked: r.checked, host: r.host, score: r.score, english: r.english,
  name: r.name, what: r.what, audience: r.audience, offer: r.offer, price: r.price, features: r.features,
  title: "", description: "", faq: [], pages: [], socials: {}, text: "",
  ...lockItems(r.items, how),
});

export const lockPack = (r: PackReport, how: LockedFor): PackReport => ({
  url: r.url, checked: r.checked, host: r.host, score: r.score, parts: r.parts, pointCount: r.pointCount,
  points: r.points.slice(0, FREE_POINTS),
  files: r.files.map(({ name, where }) => ({ name, where })),
  locked: { ...how, hidden: r.files.length },
});

/** What the site has now is public, so it stays visible, with its most important problems. The other problems, every fix and the better versions don't. */
export const lockSeo = (r: SeoReport, how: LockedFor): SeoReport => ({
  url: r.url, checked: r.checked, host: r.host, score: r.score, facts: r.facts, ai: r.ai, preview: previewOf(r, FREE_FIXES),
  cards: r.cards.map(({ id, kind, name, hint, where, optional, status, score, passed, total, current, ready }) => ({ id, kind, name, hint, where, optional, status, score, passed, total, current, ready, items: [] })),
  locked: { ...how, hidden: r.cards.filter((c) => c.ready).length },
});

export const lockBattle = (r: BattleReport, how: LockedFor): BattleReport => ({
  you: r.you, rival: r.rival, result: r.result, total: r.total, aheadCount: r.aheadCount, behindCount: r.behindCount,
  behind: r.behind.slice(0, 1).map(withoutFix), rows: [],
  locked: { ...how, hidden: Math.max(0, r.behindCount - 1) },
});
const withoutFix = <T extends { you: CheckItem }>(row: T): T => ({ ...row, you: { ...row.you, fix: undefined } });
/** The battle is free but the AI SEO kit isn't: comparing yourself with any site must not reveal the kit's fixes. */
export const hideFixes = (r: BattleReport): BattleReport => ({ ...r, behind: r.behind.map(withoutFix), rows: r.rows.map(withoutFix) });

export const lockVisibility = (r: VisibilityReport, how: LockedFor): VisibilityReport => ({
  total: r.total, rivalCount: r.rivalCount, siteCount: r.siteCount,
  engines: r.engines.map(({ engine, at, score, named, asked }) => ({ engine, at, score, named, asked, places: [] })),
  board: [], sites: [], wrong: [],
  locked: { ...how, hidden: r.rivalCount + r.siteCount },
});
