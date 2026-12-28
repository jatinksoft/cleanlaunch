import type { TextBlock, PageText } from "@/lib/html-scan";
import type { CheckItem, CheckStatus, KitReport, QA } from "./checks";
import { AI_SEARCH_BOTS } from "./generators";
import { parseRobots, robotsVerdict, isNoindex } from "./robots";
import { offerOf } from "./offer";
import { isCompanyType, isLocalType } from "./schema-types";
import { allCaps, draftTitle } from "./title";

/**
 * The reading behind the AI SEO kit. Pure functions over text we already have: no network, no AI call.
 * It only quotes the page. When the page doesn't say something, the answer stays empty instead of being guessed.
 */

/* ---------- small text helpers ---------- */

/** Cut at a word, without leaving a dangling separator. */
export function clipWords(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return cut.slice(0, space > max / 2 ? space : max).replace(/[\s,;:|–—-]{1,5}$/, "");
}

/** Whole sentences only: this text ends up on the maker's page, so it must not stop halfway. */
function clipSentences(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return end > 0 ? cut.slice(0, end + 1) : clipWords(s, max);
}

/** Page text without menus and footers; everything when the page has nothing else. */
export const mainBlocks = (page: PageText): TextBlock[] => {
  const main = page.blocks.filter((b) => !b.chrome);
  return main.length ? main : page.blocks;
};

const splitSentences = (s: string) => s.split(/(?<=[.!?])(?<!\b(?:rs|mr|mrs|ms|dr|st|jr|sr|prof|inc|ltd|vs|e\.g|i\.e|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\.)\s/i).map((x) => x.trim());

/** Cookie banners and "turn on JavaScript" notes are on the page, but say nothing about what is offered. */
const NOTICE = /\b(we|this (web)?(site|page|app)) (also )?(uses?|displays?|requires?|needs?)\b.{0,60}\b(cookies?|javascript|fallback)\b|\b(enable|turn on|activate) javascript\b|\b(we|we['’]d|additional|essential|accept|manage|reject|set|hide)\b.{0,60}\bcookies\b|\bscripts? (did|do|could)( not|n['’]t)\b|\byour browser (is|does|doesn|isn)\b/i;

const sentencesOf = (blocks: TextBlock[]): string[] =>
  blocks
    .filter((b) => b.tag !== "button")
    .flatMap((b) => splitSentences(b.text))
    .filter((s) => s.length >= 16 && s.length <= 320 && !NOTICE.test(s));

const QUESTION_START = /^(what|how|is|are|can|could|do|does|did|will|would|why|who|when|where|which|should)\b/i;
const isQuestion = (s: string) => s.length >= 10 && s.length <= 160 && s.endsWith("?") && QUESTION_START.test(s) && !/^how about\b/i.test(s);

/* ---------- questions and answers on the page ---------- */

const MAX_FAQ = 8;
const MAX_ANSWER = 1500;

/** Headings and toggles that ask something, each with the text that follows it. */
export function findFaq(page: PageText): { pairs: QA[]; unanswered: string[] } {
  const pairs: QA[] = [];
  const unanswered: string[] = [];
  const blocks = page.blocks.filter((b) => !b.chrome);
  for (let i = 0; i < blocks.length; i++) {
    const q = blocks[i];
    if (q.tag === "p" || q.tag === "li" || !isQuestion(q.text)) continue;
    let a = "";
    for (let j = i + 1; j < blocks.length && a.length < 300 && (blocks[j].tag === "p" || blocks[j].tag === "li"); j++) a += (a ? " " : "") + blocks[j].text;
    if (a.length >= 20 && /[.!?]/.test(a)) pairs.push({ q: q.text, a: clipSentences(a, MAX_ANSWER) }); // no full stop: a menu, not an answer
    else if (a.length < 20) unanswered.push(q.text);
  }
  return { pairs: uniqueQuestions(pairs).slice(0, MAX_FAQ), unanswered };
}

function uniqueQuestions(items: QA[]): QA[] {
  const seen = new Set<string>();
  return items.filter(({ q }) => {
    const key = q.toLowerCase().replace(/\W/g, "");
    return !seen.has(key) && seen.add(key);
  });
}

type Node = Record<string, unknown>;
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const isNode = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);

/** Questions in FAQPage structured data. `plain` turns HTML inside an answer into text. */
export function faqFromJsonLd(blocks: string[], plain: (html: string) => string): QA[] {
  const out: QA[] = [];
  for (const block of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(block);
    } catch {
      continue;
    }
    const nodes = asList(data).filter(isNode).flatMap((n) => [n, ...asList(n["@graph"]).filter(isNode)]);
    for (const n of nodes) {
      if (!asList(n["@type"]).includes("FAQPage")) continue;
      for (const item of asList(n.mainEntity).filter(isNode).slice(0, MAX_FAQ)) {
        const answer = asList(item.acceptedAnswer).find(isNode);
        const q = typeof item.name === "string" ? plain(item.name).slice(0, 200) : "";
        const a = typeof answer?.text === "string" ? clipSentences(plain(answer.text), MAX_ANSWER) : "";
        if (q && a) out.push({ q, a });
      }
    }
  }
  return uniqueQuestions(out).slice(0, MAX_FAQ);
}

/* ---------- key pages ---------- */

/** Matched against a whole path (after an optional language such as /en), so /blog/new-pricing is not the pricing page. */
const PAGE_KINDS: [kind: string, names: string, title: string, note: string][] = [
  ["pricing", "pricing|plans|price", "Pricing", "Plans and what each one includes"],
  ["features", "features?|product", "Features", "What the product can do"],
  ["docs", "docs?|documentation|guides?", "Documentation", "How to set it up and use it"],
  ["faq", "faqs?|questions", "FAQ", "Answers to common questions"],
  ["integrations", "(features/)?integrations?", "Integrations", "Tools it works with"],
  ["customers", "customers|case-stud(y|ies)|testimonials|reviews", "Customers", "Who uses it and what they say"],
  ["about", "about(-us)?|company|team", "About", "Who makes it"],
  ["blog", "blog|articles|resources", "Blog", "Articles and updates"],
  ["changelog", "changelog|releases|whats-new", "Changelog", "What changed recently"],
  ["contact", "contact(-us)?", "Contact", "How to reach the team"],
  ["help", "support|help(-cent(er|re))?", "Help", "Answers and support"],
];
const PAGE_TESTS = PAGE_KINDS.map(([kind, names, title, note]) => ({ kind, title, note, test: new RegExp(`^(/[a-z]{2}(-[a-z]{2})?)?/(${names})(\\.(html?|php|aspx?))?/?$`, "i") }));

export const bareHost = (h: string) => h.toLowerCase().replace(/^www\./, "");
/** acme.com and shop.acme.com belong together. */
export const sameSite = (a: string, b: string) => {
  const [x, y] = [bareHost(a), bareHost(b)];
  return x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`);
};

/** The shortest same-site link of each kind: /pricing rather than /blog/our-new-pricing. */
export function keyPages(page: PageText, base: URL): { kind: string; title: string; url: string; note: string }[] {
  const urls = new Set<string>();
  for (const { href } of page.links) {
    if (href.length > 300 || !URL.canParse(href, base)) continue;
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol) || bareHost(u.hostname) !== bareHost(base.hostname) || u.port) continue;
    urls.add(u.origin + u.pathname);
  }
  const sorted = [...urls].sort((a, b) => a.length - b.length);
  return PAGE_TESTS.flatMap(({ kind, test, title, note }) => {
    const url = sorted.find((u) => test.test(new URL(u).pathname));
    return url ? [{ kind, title, url, note }] : [];
  });
}

/** A phone number, a help site, or a contact page at an address of its own, such as /in/contact/sales. */
function otherContact(page: PageText, base: URL): string | undefined {
  const hrefs = page.links.map((l) => l.href.trim());
  const site = hrefs.flatMap((h) => (h.length <= 300 && URL.canParse(h, base) ? [new URL(h, base)] : [])).filter((u) => /^https?:$/.test(u.protocol) && sameSite(u.hostname, base.hostname));
  const found = site.find((u) => /\/contact[\w-]*(\/|\.\w{2,5}|$)/i.test(u.pathname)) ?? site.find((u) => /^(help|support|contact)\./i.test(u.hostname)) ?? site.find((u) => /\/(support|help|help-?cent(er|re)|customer-(service|care|support))\/?$/i.test(u.pathname));
  return found ? found.origin + found.pathname : hrefs.find((h) => /^tel:\+?[\d\s().-]{6,20}$/i.test(h))?.slice(4);
}

/* ---------- what the page says ---------- */

/** Amounts, but not "$500M raised". */
const MONEY = /([$€£₹]|\b(rs\.?|inr|usd|eur|gbp)) ?\d[\d,.]{0,10}(?![\d,.]*\s?(k|m|b|bn|tn|trn|million|billion|trillion|crore|lakh)\b)|\b\d[\d,.]{0,10}\s?([€£₹]|(usd|eur|gbp|inr|dollars|euros|rupees)\b)/i;
const PRICE_CUE = /(\bper|\/|\ba|\bevery) ?(month|mo|year|yr|user|seat|member|week|day)\b|\b(monthly|yearly|annually|plans?|pric(e|es|ed|ing)|costs?|from|starts?|starting|pay|one[- ]time|lifetime|subscription)\b/i;
/** Amounts that are about something else: savings, funding, results. */
const NOT_PRICE = /\b(delivery|shipping|royalt(y|ies))\b|\borders? (above|over|of|from)\b|\b(original|regular|sale|unit|current) price\b|\b(sav(e|es|ed|ing|ings)|rais(e|ed|ing)|donat\w{0,5}|funding|funded|earn(s|ed|ing)?|revenue|arr|mrr|worth|valued|refund(s|ed)?|bonus|prizes?|salary|salaries|fines?|loses?|lost|spent|made|order|total|subtotal|deposit|cart|checkout|balance|paid)\b/i;
/** "$9" alone is a price label; in a sentence the words around the amount must say it is a price. */
const isPrice = (text: string) => MONEY.test(text) && !NOT_PRICE.test(text) && !/^\+|\/ ?\w+ add-?on\b/i.test(text) && (PRICE_CUE.test(text) || (text.length <= 25 && !text.includes("%") && !/\d\s?\+|\d,\d{3},\d{3}|[$€£] ?\d{3},\d{3}/.test(text) && (text.match(/\p{L}{3,}/gu) ?? []).length <= 1));
const FREE_PRODUCT = /\bfree ([a-z]+ ){0,2}(software|tool|plan|version)\b|\bfree (forever|without limits|of charge|for (personal|individual|everyone))\b/i;
const FREE = /\bfree (tier|to use)\b|\b(100%|completely|always) free\b|^[^\d:]{1,60}\b(is|are) free\b(?! (from|of)\b)/i;
/** Free delivery, a free visit, a free extra or a trial is not what the product costs. */
const NOT_FREE = /\b(delivery|shipping|returns?|exchanges?|orders?|inspections?|estimates?|consultations?|quotes?|samples?|users|members|seats)\b|\bfree with (any|every|each|your|repair|purchase)\b|\bfree (for|during) (your |the )?(first |\d)|\btrial\b/i;
/** "Material UI: a component library. Free forever." is about someone else's product. */
const OTHER_PRODUCT = /^(?:[A-Z][\w.]*)(?: [A-Z][\w.]*)+: /;
const isFree = (text: string) => !(OTHER_PRODUCT.test(text) && !/^[^:]*\b(free|pric\w*|plans?|costs?)\b/i.test(text)) && !/\btrial\b/i.test(text) && (FREE_PRODUCT.test(text) || (FREE.test(text) && !NOT_FREE.test(text)));
const WHO = "(teams?|founders?|makers?|developers?|designers?|marketers?|freelancers?|agencies|startups?|creators?|businesses|companies|students?|teachers?|engineers?|writers?|sellers?|parents|shops?|stores|professionals|entrepreneurs|people who|anyone who)";
const AUDIENCE = new RegExp(`\\b(for|helps?) (?!example\\b)([\\w-]{1,30} ){0,3}${WHO}\\b`, "i");
/** "Clogged drains are common for homeowners" is about drains: for these words the business must speak about itself. */
const CLIENTS = /\b(for|helps?) ([\w-]{1,30} ){0,3}(homeowners?|families|patients|couples|brides)\b/i;
/** "Tools for Designers: a course" is the title of something, not what the page says about its customers. */
const TITLE_OF = /\b(for|helps?) [^.:!?]{2,60}:\s/i;
const MADE_FOR = /\b(built|made|designed|created|perfect|ideal|trusted) (for|by)\b/i;
/** True for a few weeks: no way to describe a business. */
const NEWS = /\b(orders?|deliver(y|ed|ies)|shipping|dispatch(ed)?|christmas|diwali|holidays?|black friday|closed|coupon|promo code|sale ends)\b|% off\b/i;
const START = /\b(book|schedule|request|get) (a|an|your) (free |quick |online )?([a-z]+ )?(appointment|consultation|estimate|quote|visit|table|demo)\b|\bhow (it|\w{2,30}) works\b|\bget started (by|in|with)\b|\bstep (1|one)\b|\bin (\d{1,3}|one|two|three|a few) (easy |simple )?(steps?|minutes?)\b/i;
/** A button that says how to begin. It answers the question, but is no sentence for our files. "Sign up" may be for a newsletter. */
const START_BUTTON = /^(book|order|shop|buy|schedule) (now|online)\b|^(download|call us)( now| free| today)?$|\bcreate (a|an|your) (free )?account\b|\bdownload now\b/i;
const COMPARE = /\balternatives?\b|\bcompared (to|with)\b|\bunlike\b|\binstead of\b|\bwithout (having|needing) to\b/i;
const PROOF = /\b(feedback|reviews?) from (our )?(clients|customers|patients|guests)\b|\b(client|customer|patient|guest) (reviews|stories|testimonials)\b|\btrusted by\b|\btestimonials?\b|\bloved by\b|\bcase stud(y|ies)\b|\bwhat (our )?(customers|clients|patients|guests|users|people) (say|are saying)\b|\b\d[\d,.]{0,10}[km]?\+? (happy )?(users|customers|teams|companies|developers|founders|makers|downloads|reviews)\b/i;
const VERBS = /^(is|are|helps?|lets?|gives?|makes?|turns?|allows?|enables?|automates?|creates?|builds?|sends?|finds?|connects?|brings?|combines?|provides?|offers?)\b/i;
const GENERIC = /^(our |welcome|meet |visit |shop |new arrivals|let['’]s |features?|pricing|plans|faqs?|frequently asked|testimonials?|about|contact|blog|products?|resources|company|legal|support|how it works|get(ting)? started|sign up|log ?in|start|try|join|ready|subscribe|newsletter|trusted by|loved by|what .* say|why |questions)/i;

/** A customer's quote ("Acme helps us…") or half a thought ("Plus, …") is not how a product describes itself. */
const quotable = (s: string) => !/\b(us|me|my|I)\b|\bour (company|teams?|business|clients|staff)\b/.test(s) && !/^(plus|and|but|also|so|or)\b/i.test(s);

const PERIOD = /(\bper|\/|\ba|\bevery) ?(month|mo|year|yr|user|seat|member|week|day)\b|\b(monthly|yearly|one[- ]time|lifetime)\b/i;
/** Is the amount clearly a price? A bare "$125" may come from a picture of the product, and "From $20,000" from one item in a shop. */
export const surePrice = (text: string | undefined) => !!text && (isFree(text) || (PRICE_CUE.test(text) && MONEY.test(text) && (text.length > 22 || PERIOD.test(text))));

/** Lower case, with one kind of apostrophe: "Haldiram’s" and "Haldiram's" are one name. */
export const lower = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'");

/**
 * "Acme helps freelancers…": the sentence an assistant can quote when asked what Acme is.
 * "Acme is always top of our list" is a customer talking.
 */
function definition(names: string[], sentences: string[]): string | undefined {
  const about = (verbs: RegExp) => (s: string) => s.length >= 30 && quotable(s) && !(/\bour\b/i.test(s) && !/\bwe\b/i.test(s)) && names.some((n) => lower(s).startsWith(`${lower(n)} `) && verbs.test(s.slice(n.length + 1)));
  // "Acme is a …" says it anywhere. "Acme provides …" says it at the top; further down it is about one detail.
  return sentences.find(about(/^(is|are) (an?|the|your|one of)\b/i)) ?? sentences.slice(0, 6).find(about(VERBS));
}

/** "Plausible Analytics" on plausible.io is also just "Plausible". */
function shortName(name: string, host: string): string {
  const first = name.split(" ")[0];
  return first.length >= 4 && host.startsWith(first.toLowerCase()) ? first : name;
}

/** Small headings under one that says "Features" or "Services": only there can we be sure what they are. */
export function namedFeatures(blocks: TextBlock[]): string[] {
  const at = blocks.findIndex((b) => /^h[1-3]$/.test(b.tag) && /^((our|key|main|core|all|top) )*(features?|services|capabilities|practice areas|treatments)$|^what (we (do|offer)|you get)$/i.test(b.text.trim()));
  if (at < 0) return [];
  const level = blocks[at].tag;
  const end = blocks.findIndex((b, i) => i > at && /^h[1-6]$/.test(b.tag) && b.tag <= level);
  const inside = blocks.slice(at + 1, end < 0 ? undefined : end).filter((b) => /^h[2-5]$/.test(b.tag));
  const first = inside[0]?.tag;
  return [...new Set(inside.filter((b) => b.tag === first).map((b) => b.text))].filter((t) => t.length >= 3 && t.length <= 90 && !/[?!…]$/.test(t)).slice(0, 8);
}

function featureHeadings(blocks: TextBlock[]): string[] {
  const pick = (tags: string[]) =>
    [...new Set(blocks.filter((b) => tags.includes(b.tag)).map((b) => b.text))].filter((t) => {
      const words = t.split(" ").length;
      return words >= 2 && words <= 10 && t.length >= 8 && t.length <= 90 && !/[.?!…]$/.test(t) && !GENERIC.test(t);
    });
  const small = pick(["h3", "h4"]);
  return (small.length >= 3 ? small : pick(["h2", "h3", "h4"])).slice(0, 6);
}

/**
 * Keep a description of a good length; otherwise build one from the page's own sentences. A short one grows only by
 * what the page says about itself; any other sentence may have nothing to do with it.
 */
function draftDescription(current: string, sure: (string | undefined)[], loose: string[]): string {
  const candidates = (current ? sure : [...sure, ...loose]).filter((c) => !c || !allCaps(c));
  if (current.length >= 70 && current.length <= 165) return current;
  let out = current;
  for (const c of candidates) {
    if (out.length >= (current ? 70 : 60)) break;
    if (!c || out.toLowerCase().includes(c.toLowerCase())) continue;
    // "Acme" + "Acme helps…" would say the name twice.
    out = out && !c.toLowerCase().startsWith(out.toLowerCase().replace(/[.!?…]$/, "")) ? `${/[.!?…]$/.test(out) ? out : `${out}.`} ${c}` : c;
    if (!/[.!?…]$/.test(out)) out += ".";
  }
  // Too short to be worth suggesting: better none than one that fails our own check.
  if (out.length <= 160) return current || out.length >= 60 ? out : "";
  const whole = clipSentences(out, 160);
  // "Looking for the best?" without its answer is no ending.
  const parts = splitSentences(whole);
  while (parts.length > 1 && parts[parts.length - 1].endsWith("?")) parts.pop();
  const ending = parts.join(" ");
  if (ending.length >= 70 && /[.!?…]$/.test(ending)) return ending;
  // Half a sentence is no better version: keep theirs, and let the notes say what to do.
  return current;
}

export type KitInput = {
  url: URL;
  canonical?: URL;
  /** robots meta tags and X-Robots-Tag, joined and lower case. */
  directives: string;
  lang?: string;
  pageTitle: string;
  metaDescription: string;
  /** og:description: the site's own words when it has no meta description. */
  shareText?: string;
  info: { name?: string; tagline?: string; logo?: string; email?: string; socials: KitReport["socials"] };
  image?: string;
  home: PageText;
  /** Pricing and FAQ pages, loaded only when the home page left those questions open. */
  extra: PageText[];
  /** The pricing page among them, if we could read it. */
  pricing: PageText | null;
  faq: QA[];
  unanswered: string[];
  pages: ReturnType<typeof keyPages>;
  /** Undefined = we couldn't load it. */
  robots: string | null | undefined;
  llms: boolean | undefined;
  schemaTypes: string[];
  /** The JSON-LD names the company, maybe inside a block about the website. */
  company: boolean;
};

/** Any amount on a pricing page. The "$" and the "18" often sit in elements of their own. */
function amountOn(page: PageText): string | undefined {
  const texts = page.blocks.map((b, i) => (/^[$€£₹]$/.test(b.text.trim()) ? `${b.text.trim()}${page.blocks[i + 1]?.text ?? ""}` : b.text));
  return texts.find((t) => t.length <= 60 && MONEY.test(t) && !NOT_PRICE.test(t));
}

/** Is a price stated here? Decides whether the pricing page is worth a request. */
export const mentionsPrice = (page: PageText) => page.blocks.some((b) => !b.chrome && (isPrice(b.text) || isFree(b.text)));

export function analyseKit(k: KitInput): Omit<KitReport, "score"> {
  const host = bareHost(k.url.hostname);
  // "Acme: the best shop | Acme" → "Acme"
  const name = (k.info.name || host).split(/\s*:\s+|\s+[|–—-]\s+/)[0] || host;
  const blocks = mainBlocks(k.home);
  const extraBlocks = k.extra.flatMap(mainBlocks);
  const text = blocks.map((b) => b.text).join("\n");
  const words = text.split(/\s+/).filter(Boolean).length;
  const names = [...new Set([name, shortName(name, host)])];
  const answers = k.faq.flatMap((f) => splitSentences(f.a));
  const sentences = [...splitSentences(k.metaDescription).filter((s) => s.length >= 16), ...sentencesOf(blocks), ...answers];
  const all = [...sentences, ...sentencesOf(extraBlocks)];
  const h1 = blocks.find((b) => b.tag === "h1")?.text;
  type Test = { test: (text: string) => boolean };
  const quote = (re: Test, from = all) => {
    // Whole sentences only: these end up on the maker's page.
    return from.find((x) => x.length <= 320 && quotable(x) && re.test(x));
  };
  /** Short labels such as "$9" or "How it works" are no sentence, but they do answer. */
  const label = (re: Test) => {
    const b = [...blocks, ...extraBlocks].find((x) => x.tag !== "button" && re.test(x.text));
    return b && clipWords(b.text, 120);
  };

  const english = !k.lang || /^en\b/i.test(k.lang.trim());
  const what = definition(names, all);
  const named = (s: string) => names.some((n) => lower(s).includes(lower(n)));
  const speaksOfItself = (s: string) => /\b(we|our)\b/i.test(s) || named(s);
  const opening = new Set([...sentences.slice(0, 8), h1]);
  const audience = quote({ test: (s) => AUDIENCE.test(s) && !s.endsWith("?") && !/\bth(is|ese) \w+ for\b/i.test(s) && !MONEY.test(s) && !TITLE_OF.test(s) && (opening.has(s) || MADE_FOR.test(s) || speaksOfItself(s)) }) ?? quote({ test: (s) => CLIENTS.test(s) && speaksOfItself(s) });
  // "A vs B" may be any article: only with their own name in it is it about them.
  const compared = quote({ test: (s) => COMPARE.test(s) && speaksOfItself(s) && !/\bfees?\b/i.test(s) }) ?? quote({ test: (s) => /\b(vs\.?|versus)\s/i.test(s) && named(s) });
  const amount: Test = { test: isPrice };
  const price = (quote(amount) ?? label(amount) ?? quote({ test: isFree }) ?? label({ test: isFree }))?.replace(/[\s|]+$/, "").replace(/^(.{4,60}?)(?:\s*\1)+$/, "$1"); // one price for each billing period, all in the HTML
  const listed = namedFeatures(blocks);
  const features = listed.length >= 2 ? listed : featureHeadings(blocks);
  const page = (kind: string) => k.pages.find((p) => p.kind === kind)?.url;

  const items: CheckItem[] = [];
  const add = (group: string, id: string, title: string, status: CheckStatus, detail: string, fix: string) =>
    items.push({ group, id, label: title, status, detail, fix: status === "pass" ? undefined : fix });

  /* Can assistants get in? */
  const REACH = "Can AI reach your page";
  const groups = parseRobots(k.robots ?? "");
  const path = k.url.pathname + k.url.search;
  const blocked = AI_SEARCH_BOTS.filter((bot) => !robotsVerdict(groups, bot, path).allowed);
  // A robots.txt we couldn't read may say anything.
  if (k.robots !== undefined) add(REACH, "bots", "AI search crawlers", blocked.length ? "fail" : "pass", blocked.length ? `robots.txt blocks ${blocked.join(", ")}.` : "robots.txt lets ChatGPT, Claude and Perplexity read this page.", "Remove the Disallow rule for these crawlers. Blocking AI training is a separate choice and can stay.");
  const google = robotsVerdict(groups, "Googlebot", path).allowed;
  const hidden = isNoindex(k.directives) || !google;
  const noSnippet = /\bnosnippet\b|max-snippet:\s*0\b/.test(k.directives);
  if (k.robots !== undefined || hidden || noSnippet) add(REACH, "listed", "Allowed in search results", hidden ? "fail" : noSnippet ? "warn" : "pass", hidden ? (google ? "The page has a noindex rule." : "robots.txt blocks Googlebot.") : noSnippet ? "A nosnippet rule stops Google from quoting the page, also in its AI answers." : "Search engines may list and quote it.", "Remove the rule. AI answers with sources mostly start from a search index.");
  // A leftover localhost or staging address here would otherwise end up in every file we make.
  const elsewhere = !!k.canonical && (bareHost(k.canonical.hostname) !== host || k.canonical.protocol !== k.url.protocol);
  // Naming your own shop.acme.com can be a choice.
  const sibling = elsewhere && k.canonical?.protocol === k.url.protocol && sameSite(k.canonical.hostname, host);
  add(REACH, "canonical", "Canonical link", sibling ? "warn" : elsewhere ? "fail" : "pass", elsewhere ? `It names another address: ${k.canonical?.toString().slice(0, 200)}` : k.canonical ? "It names this website." : "None, so this address counts.", "Point the canonical link to this page's own address. As it is, search engines may list the other one instead.");
  add(REACH, "text", "Readable without JavaScript", words >= 150 ? "pass" : words >= 50 ? "warn" : "fail", `${words} ${words === 1 ? "word" : "words"} in the HTML your server sends${k.home.noscript ? ", some of them in <noscript> for visitors without JavaScript" : ""}.`, "Render your main text on the server. Many AI crawlers don't run JavaScript, so they see only this.");

  /* Do they understand it? */
  const CLEAR = "Can AI understand it";
  add(CLEAR, "definition", "One clear sentence", what ? "pass" : "warn", what ? `“${clipWords(what, 200)}${what.length > 200 ? "…" : ""}”` : `No sentence starts with “${name} is…” or “${name} helps…”.`, `Write one near the top: “${name} is a … for … that …”. Assistants quote sentences like this.`);
  const td = Number(k.pageTitle.length >= 15 && k.pageTitle.length <= 65) + Number(k.metaDescription.length >= 70 && k.metaDescription.length <= 165);
  add(CLEAR, "meta", "Title and description", td === 2 ? "pass" : k.pageTitle && k.metaDescription ? "warn" : "fail", !k.pageTitle ? "The page has no title." : !k.metaDescription ? "The page has no description." : `${k.pageTitle.length} and ${k.metaDescription.length} characters.`, "Write a title of 15 to 65 characters and a description of 70 to 165.");
  add(CLEAR, "h1", "Main heading", h1 ? "pass" : "warn", h1 ? `“${clipWords(h1, 120)}${h1.length > 120 ? "…" : ""}”` : "No H1 heading in the HTML.", "Add one H1 that says what you do.");
  const described = k.company || k.schemaTypes.some((t) => isCompanyType(t) || /^(Product|SoftwareApplication|WebApplication|MobileApplication|SoftwareSourceCode)$/.test(t));
  add(CLEAR, "schema", "Structured data", described ? "pass" : "warn", described ? `Found ${k.schemaTypes.slice(0, 4).join(", ")}.` : k.schemaTypes.length ? `Found ${k.schemaTypes.slice(0, 4).join(", ")}, but nothing about your company or product.` : "None found.", "Add structured data that describes your company and product.");
  add(CLEAR, "llms", "llms.txt", k.llms === false ? "warn" : "pass", k.llms === undefined ? "We couldn't check it just now." : k.llms ? "Found." : "Not found. It is optional, and the big assistants don't promise to read it.", "Publish a short llms.txt with your key facts and pages.");

  /* Does the page answer what buyers ask? */
  const ASK = "Questions buyers ask AI";
  // Nobody asks what a bakery costs or how to get started with a dentist.
  const local = k.schemaTypes.some(isLocalType);
  const asked = {
    price: local ? `What does ${name} charge?` : `How much does ${name} cost?`,
    start: local ? `How do I book or order from ${name}?` : `How do I get started with ${name}?`,
    compare: local ? `Why choose ${name}?` : `How is ${name} different from the alternatives?`,
  };
  const ask = (id: string, question: string, answer: string | undefined, fix: string) => add(ASK, id, question, answer ? "pass" : "warn", answer ? `The site says: “${answer}”` : "We found no clear answer.", fix);
  ask("who", `Who is ${name} for?`, audience, "Name your customer in plain words: “Made for freelance designers”.");
  // Amounts we can't tie to a plan ("+$9/month" for an extra) still mean the page shows its prices.
  const amounts = k.pricing && !price ? amountOn(k.pricing) : undefined;
  if (amounts) add(ASK, "price", asked.price, "pass", `Your pricing page shows amounts such as “${amounts}”. Make sure it says which plan each one is for.`, "");
  else ask("price", asked.price, price, k.pricing ? "Your pricing page shows no price in its HTML. Render the numbers on the server." : local ? "Give a price or a price range as text on the page." : "Say the price, or that there is a free plan, as text on the page.");
  ask("does", local ? `What does ${name} offer?` : `What can ${name} do?`, features.length >= 3 ? features.slice(0, 3).join(" · ") : undefined, `Give each main ${local ? "service or product" : "feature"} its own short heading.`);
  // Not under a heading like "Services", so we can't be sure what these name.
  const last = items[items.length - 1];
  if (last.status === "pass" && listed.length < 2) last.detail = `Your headings: “${features.slice(0, 3).join(" · ")}”. Make sure they name what you offer.`;
  // Two buttons side by side read as one: "Read the docs Book a demo".
  const start = (quote(START) ?? label(START))?.replace(/^[^.:!?,–—-]*[a-z] (?=(Book|Schedule|Request|Get) (a|an|your|started) )/, "");
  ask("start", asked.start, start ?? k.home.blocks.find((b) => b.text.length <= 60 && (START_BUTTON.test(b.text) || (page("pricing") && /^sign up\b/i.test(b.text))))?.text, local ? "Say how: “Book a visit online” or “Call to order”." : "Add a short “How it works” section with the steps.");
  ask("compare", asked.compare, compared, local ? "Say what you do differently from others nearby." : "Say what you do differently, and name what people use today.");
  ask("proof", `Do people trust ${name}?`, quote(PROOF), "Show real reviews, customer names or numbers. Only true ones.");
  // We know such pages and questions by their English names only: in another language, not finding one means nothing.
  const help = k.info.email ?? page("contact") ?? page("help") ?? otherContact(k.home, k.url);
  if (help || english) ask("help", "How do I get help?", help, "Link a contact page or show an email address.");
  const faqStatus: CheckStatus = k.faq.length >= 3 ? "pass" : "warn";
  if (faqStatus === "pass" || english) add(ASK, "faq", "Questions and answers on the page", faqStatus, k.unanswered.length && k.faq.length < 3 ? `${k.unanswered.length === 1 ? "1 question has" : `${k.unanswered.length} questions have`} no answer in the HTML, probably because it loads on click.` : `${k.faq.length} found.`, k.unanswered.length ? "Keep the answers in the HTML and only hide them with CSS or <details>." : "Add at least three, as text people can see on the page.");

  const covered = (re: RegExp) => k.faq.some((f) => re.test(f.q));
  const common: (QA & { skip: boolean })[] = [
    { q: `What is ${name}?`, a: what ?? "", skip: covered(/^what (is|does)\b/i) },
    { q: `Who is ${name} for?`, a: audience && audience !== what ? audience : "", skip: covered(/\bwho\b/i) },
    { q: asked.price, a: price && price.length >= 20 ? price : "", skip: covered(/\b(cost|price|pricing|charge|fees?|free|pay)\b/i) },
    { q: asked.start, a: "", skip: covered(/\b(start|set ?up|install|works?|book|order|appointment)\b/i) },
    { q: asked.compare, a: "", skip: covered(/\b(different|better|compare|alternatives?|why)\b/i) },
  ];
  const faq = [...k.faq, ...common.filter((c) => !c.skip).map(({ q, a }) => ({ q, a }))].slice(0, MAX_FAQ);

  return {
    url: k.canonical && !elsewhere ? k.canonical.toString() : k.url.toString(),
    checked: k.url.toString(),
    host,
    items,
    name,
    what,
    audience,
    offer: offerOf({ name, host, pageTitle: k.pageTitle.slice(0, 300), metaDescription: k.metaDescription.slice(0, 500), tagline: k.info.tagline ?? h1?.slice(0, 200), what, audience, english }),
    price,
    features,
    featuresNamed: listed.length >= 2,
    title: draftTitle(k.pageTitle, names, host, k.info.tagline ?? h1),
    description: draftDescription(k.metaDescription, [k.metaDescription ? undefined : k.shareText, what, audience], sentencesOf(blocks.filter((b) => b.tag === "p")).slice(0, 10).filter((s) => speaksOfItself(s) && !NEWS.test(s)).slice(0, 3)),
    pageTitle: k.pageTitle.slice(0, 1000),
    metaDescription: k.metaDescription.slice(0, 2000),
    tagline: k.info.tagline ?? (h1 && h1.length <= 120 ? h1 : undefined),
    faq,
    // On the address the site itself names, so one file never mixes www and non-www.
    pages: k.pages.map(({ title, url, note }) => ({ title, url: k.canonical && !elsewhere ? k.canonical.origin + new URL(url).pathname : url, note })),
    image: k.image,
    logo: k.info.logo === k.image ? undefined : k.info.logo, // a share picture is no logo
    email: k.info.email,
    socials: k.info.socials,
    text: text.slice(0, 5000),
    english,
  };
}
