import type { AiFacts, CheckItem, KitReport, SeoCard } from "./checks";
import { buyerQuestions } from "./offer";
import { parseRobots, robotsVerdict } from "./robots";

/** What only the AI report shows, on top of the checks it shares with the SEO report. Pure. */

/** The crawlers behind each assistant. Google and Copilot answer from their search index, so a noindex rule shuts them out too. */
const ASSISTANTS = [
  { name: "ChatGPT", bots: ["OAI-SearchBot", "ChatGPT-User"] },
  { name: "Claude", bots: ["Claude-SearchBot", "Claude-User"] },
  { name: "Perplexity", bots: ["PerplexityBot", "Perplexity-User"] },
  { name: "Google AI answers", bots: ["Googlebot"], index: "google" },
  { name: "Microsoft Copilot", bots: ["Bingbot"], index: "bing" },
] as const;

type Input = {
  kit: KitReport;
  /** Null = there is none. Undefined = we couldn't read it. */
  robots: string | null | undefined;
  path: string;
  /** A rule on the page itself that keeps it out of that index. */
  noindex: { google: boolean; bing: boolean };
  noSnippet: boolean;
  /** False when the page was longer than we read: then "not found" means nothing. */
  whole: boolean;
  html: string;
  /** Paths on the same website that the page links to. */
  paths: string[];
};

function assistants({ robots, path, noindex, noSnippet }: Input): AiFacts["assistants"] {
  const groups = parseRobots(robots ?? "");
  return ASSISTANTS.map((a) => {
    if ("index" in a && noindex[a.index]) return { name: a.name, status: "blocked", detail: "The page has a noindex rule." };
    if (robots === undefined) return { name: a.name, status: "unknown", detail: "We couldn't read robots.txt just now." };
    const shut = a.bots.filter((b) => !robotsVerdict(groups, b, path).allowed);
    if (shut.length) return { name: a.name, status: shut.length === a.bots.length ? "blocked" : "part", detail: `robots.txt blocks ${shut.join(" and ")}.` };
    if ("index" in a && a.index === "google" && noSnippet) return { name: a.name, status: "part", detail: "A nosnippet rule stops it from quoting you." };
    return { name: a.name, status: "open", detail: `${a.bots.join(" and ")} may read this page.` };
  });
}

/** The page's own answers. A question we couldn't judge (another language, a cut page) is left out, not called open. */
function known({ kit }: Input): AiFacts["known"] {
  const row = (id: string, label: string, value: string | undefined) => {
    const item = kit.items.find((i) => i.id === id);
    // Prices are often glued to the word after them: "$0per seat".
    const said = (value || item?.detail.replace(/^The site says: “(.*)”$/, "$1"))?.replace(/(\d|USD|EUR|GBP|INR)(?=(per|a|free|month|user|seat)\b)/gi, "$1 ");
    return item ? [{ label, value: item.status === "pass" ? said : undefined }] : [];
  };
  return [
    { label: "Your name", value: kit.name },
    ...(kit.english ? [
      ...row("definition", "What you are", kit.what),
      ...row("who", "Who it is for", kit.audience),
      // Not under a heading such as "Services", they may be about anything.
      ...row("does", kit.featuresNamed ? "What you offer" : "Your headings", kit.features.slice(0, kit.featuresNamed ? 5 : 3).join(" · ")),
      ...row("price", "What it costs", kit.price),
    ] : []),
    ...row("help", "How to reach you", kit.email),
  ];
}

/** With one of these, everything else on the page helps little, so the score is held down. */
function closed(input: Input, list: AiFacts["assistants"]): string | undefined {
  const shut = list.filter((a) => a.status === "blocked").map((a) => a.name);
  if (input.kit.items.some((i) => i.id === "text" && i.status === "fail")) return "There is almost no text in the HTML, so most AI crawlers see an empty page.";
  return shut.length > 1 ? `${shut.slice(0, -1).join(", ")} and ${shut.at(-1)} can't read this page.` : undefined;
}

export function aiFacts(input: Input): AiFacts {
  const list = assistants(input);
  return { assistants: list, known: known(input), questions: input.kit.offer ? buyerQuestions(input.kit.offer) : [], closed: closed(input, list) };
}

const ABOUT = /\/(about[\w-]*|our-story|story|who-we-are|company|our-team|mission)(\.\w{2,5})?\/?$/i;
/** A profile that is named in the code but not linked in a way we can read: then we don't say there is none. */
const PROFILE = /(?:\/\/|\.)(?:x|twitter|linkedin|instagram|youtube|facebook|tiktok|github|pinterest)\.com(?:\\?\/)+(?!intent|share|sharer|embed|watch|dialog|home\b|hashtag|tr\b|plugins|iframe_api|sdk)[\w@.-]{2,}/i;

/** Signs of a real business that the SEO checks don't look for. */
export function trustCard({ kit, whole, html, paths }: Input): SeoCard {
  const about = paths.filter((p) => ABOUT.test(p)).sort((a, b) => Number(/\/about/i.test(b)) - Number(/\/about/i.test(a)) || a.length - b.length)[0];
  const profiles = Object.values(kit.socials);
  const item = (id: string, label: string, ok: boolean, detail: string, fix: string): CheckItem => ({ group: "", id, label, status: ok ? "pass" : "warn", detail, fix: ok ? undefined : fix });
  const items = [
    // We know the English names of such pages only.
    (about || (whole && kit.english)) && item("aboutPage", "About page", !!about, about || "We found no link to a page such as /about.", "Link a page that says who runs the business, since when and where."),
    (profiles.length > 0 || (whole && !PROFILE.test(html))) && item("profiles", "Your profiles elsewhere", profiles.length > 0, profiles.length ? `${profiles.length} linked: ${profiles.join(", ")}` : "This page links to none of your social profiles.", "Link the profiles you really use, such as LinkedIn or YouTube."),
  ].filter((i) => !!i);
  const passed = items.filter((i) => i.status === "pass").length;
  return { id: "trust", kind: "page", name: "Trust", hint: "", where: "", status: passed === items.length ? "good" : "improve", items, passed, total: items.length, ready: false };
}
