/** Page titles: does one fit in search results, and how to shorten it without losing the brand. Pure. */

/** Rough width in pixels at the size Google uses on a computer (Arial, 20 px). */
export function titleWidth(title: string): number {
  let px = 0;
  // Vowel signs and accents sit on the letter before them.
  for (const c of title.normalize("NFC").replace(/\p{M}/gu, "")) px += /[ilj|'.,:;!ItfrI()[\] -]/.test(c) ? 6 : /[mwMW@%]/.test(c) ? 17 : /[A-Z&]/.test(c) ? 13.5 : c.codePointAt(0)! > 0x2e80 ? 20 : 11;
  return Math.round(px);
}
export const MAX_TITLE_PX = 600;
/** Our width is an estimate: only warn when it is clearly over. */
const SLACK_PX = 30;
export const fitsWidth = (title: string) => titleWidth(title) <= MAX_TITLE_PX + SLACK_PX;
export const fitsLength = (title: string) => title.length >= 15 && title.length <= 65;
const fits = (title: string) => fitsLength(title) && fitsWidth(title);

const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export const hasName = (title: string, names: string[]) => names.some((n) => bare(n) && bare(title).includes(bare(n)));

/** Written in capitals, apart from a stray "20th". Scripts without capitals never are. */
export function allCaps(s: string): boolean {
  const letters = s.replace(/[^\p{L}]/gu, "");
  return letters.length > 12 && letters.replace(/\P{Lu}/gu, "").length >= letters.length * 0.85;
}

const SEPARATOR = /(\s+[|\-–—·•]\s+)/;

/**
 * The title without its last extra parts, in the owner's own words, order and separators. The brand always stays.
 * Undefined when no such title fits.
 */
function shorten(title: string, names: string[], host: string): string | undefined {
  const pieces = title.split(SEPARATOR); // part, separator, part, …
  const parts = pieces.filter((_, i) => i % 2 === 0);
  // The website's address is the surest sign of which part is the brand: a guessed name may just be the first part.
  const site = bare(host.split(".")[0]);
  const tests = [(p: string) => bare(p) === site, (p: string) => names.some((n) => bare(p) === bare(n)), (p: string) => bare(p).includes(site), (p: string) => hasName(p, names)];
  const brand = tests.map((t) => parts.findIndex(t)).find((i) => i >= 0);
  if (brand === undefined) return undefined;
  // "Acme Store | Shoes | Acme" has the name twice: the spare one goes first, and nothing else may have to.
  if (parts.some((p, i) => i !== brand && bare(p).includes(bare(parts[brand])))) {
    const rest = parts.flatMap((_, i) => (i === brand ? [] : [i])).map((i, at) => (at ? pieces[i * 2 - 1] : "") + parts[i]).join("");
    return fits(rest) ? rest : shorten(rest, names, host);
  }
  const others = parts.flatMap((_, i) => (i === brand ? [] : [i]));
  for (let n = others.length - 1; n > 0; n--) {
    const keep = [...others.slice(0, n), brand].sort((a, b) => a - b);
    const short = keep.map((i, at) => (at ? pieces[i * 2 - 1] : "") + parts[i]).join("");
    if (fits(short)) return short;
  }
  return undefined;
}

/** A title we can stand behind, or the current one: a suggestion that fails our own checks is worse than none. */
export function draftTitle(current: string, names: string[], host: string, line: string | undefined): string {
  if (current && fits(current)) return current;
  const short = current && shorten(current, names, host);
  if (short) return short;
  // "About us" or "Welcome" says nothing about the page.
  const useful = line && line.length >= 12 && !allCaps(line) && !/^(welcome|home|about|contact)\b/i.test(line) ? line : undefined;
  const options = !useful ? [] : hasName(useful, names) ? [useful] : names.map((n) => `${n}: ${useful}`);
  // Without a title, a line that lacks the brand still beats a bare name.
  return options.find(fits) ?? (current || (useful && fits(useful) ? useful : names[0]));
}

/** The parts of the old title that the shorter one drops. Empty when the new one isn't a shorter version of it. */
export function leftOut(old: string, short: string): string[] {
  const parts = (t: string) => t.split(SEPARATOR).filter((_, i) => i % 2 === 0);
  const kept = parts(short);
  const before = parts(old);
  return kept.every((p) => before.includes(p)) ? before.filter((p) => !kept.includes(p) && !bare(short).includes(bare(p))) : [];
}
