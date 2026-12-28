/**
 * What a website sells, in the few words a buyer would type, read from its own title and description.
 * The AI visibility questions are built from it. When the page only has a slogan there is no answer:
 * the maker is asked, because questions about the wrong product would make the whole report wrong.
 */

export type Offer = { category: string; audience?: string; place?: string };
type Page = { name: string; host: string; pageTitle: string; metaDescription: string; tagline?: string; what?: string; audience?: string; english: boolean };

const TOOL = /\b(software|apps?|platforms?|tools?|toolkits?|apis?|sdks?|librar(?:y|ies)|frameworks?|plugins?|extensions?|crm|cms|erp|systems?|builders?|generators?|editors?|trackers?|checkers?|calculators?|planners?|schedulers?|marketplaces?|director(?:y|ies)|alternatives?|dashboards?|chatbots?|assistants?|templates?|browsers?|databases?|games?|managers?|recorders?|bots?|workspaces?|blockers?|orchestrators?|finders?|designers?|copilots?|analytics|agents?|scanners?|converters?|makers?|optimi[sz]ers?|monitors?|analy[sz]ers?|wallets?|automation|dictation|transcription|staging|hosting)$/i;
const SERVICE = /\b(services?|agenc(?:y|ies)|studios?|clinics?|dentists?|doctors?|hospitals?|restaurants?|caf[eé]s?|coffee shops?|baker(?:y|ies)|patisseries?|hotels?|resorts?|salons?|spas?|gyms?|firms?|compan(?:y|ies)|contractors?|consultanc(?:y|ies)|consultants?|schools?|academ(?:y|ies)|courses?|lawyers?|attorneys?|law firms?|accountants?|plumbers?|electricians?|photographers?|florists?|stores?|shops?|brands?|dealers?|rentals?|providers?|manufacturers?|suppliers?)$/i;
const GOODS = /\b(clothing|apparel|footwear|furniture|jewell?ery|skincare|cosmetics|coffee|tea|decor|bedding|luggage|stationery)$/i;
// "The app" or "online store" alone says nothing about what it is for.
const VAGUE = /^(?:(?:online|official|web|mobile|digital|business|new|own|expert|professional|quality|trusted|complete|full|all-in-one|macos|mac|ios|iphone|android|desktop|chrome|browser|windows|linux|native|rust|swift|open|source|extensions?|plugins?|ai|cloud|saas|global|international|national|local|indian|american|british|european|australian|canadian|german|french|italian|de|facto|other|good|trustworthy|reliable|genuine|authentic|famous|well-known|favou?rite|loved|homegrown|consumer|lifestyle|luxury|premium|everyday|modern|fast-growing|growing|d2c|direct-to-consumer|products?|solutions?|services?|software|apps?|platforms?|tools?|systems?|stores?|shops?|compan(?:y|ies)|brands?|websites?|site|firms?|and|&)\s*)+$/i;
const PRAISE = /^(?:(?:an?|the|your|our|its|one of the|buy|shop|get|try|order|best|better|leading|top|top-rated|#1|no\.? ?1|number one|world['’]s|most|india['’]s|award-winning|trusted|trustworthy|reliable|genuine|authentic|famous|well-known|homegrown|fast(?:est)?-growing|powerful|simple|simplest|easy|easiest|easy-to-use|modern|beautiful|free|privacy-first|versatile|finest|fastest|fast|last|only|first|great|premium|licensed|certified|lightweight|flexible|comfortable|ultimate|all-new|new(?! (?:York|Delhi|Jersey|Zealand|Orleans|England|Mexico|Hampshire)\b)|affordable|cheap(?:est)?|professional|quality|high-quality|popular|favou?rite|smart(?:er|est)?|and|&)[\s,]+)+/i;
const PEOPLE = /\b(teams?|developers?|designers?|engineers?|freelancers?|creators?|startups?|founders?|makers?|agencies|publishers?|writers?|bloggers?|marketers?|shops|stores|sellers|merchants|retailers|students?|teachers?|schools|parents|kids|children|women|men|small businesses|contractors|lawyers|doctors|dentists|accountants|restaurants|hotels|nonprofits|researchers|photographers|artists|musicians|gamers|landlords|companies|enterprises|professionals|beginners|pets|dogs|cats|babies|recruiters|coaches|consultants|firms|brands|local businesses|growing businesses)$/i;
const NO_PLACE = /^(One|Minutes|Seconds|Hours|Days|Your|The|A|An|Real|Less|Just|Under|Style|Every|Any|All|Bulk|Stock|Private|Public|Person|Beta)\b/;

// "Plan, build and review software" is what you do with it, not what it is.
const DOING = /^(?:(?:replace|find|turn|create|make|get|stop|discover|build|manage|send|write|convert|grow|generate|automate|save|protect|transform|unlock|boost|never|let|know|own|collect|capture|publish|organi[sz]e|stage|earn|invest|learn|sell|start|see|connect|launch|ship|keep|give|take|bring|join|add|use|read|watch|listen|explore|meet|hit|track|swap|predict|reach|win|hire|import|export|understand|reimagining)\b(?!-)|\w+(?:,| and| &) (?:build|review|manage|track|share|send|sell|grow|ship|publish|edit)\b|(?:plan|review|run|design|book|edit|record|share|monitor|chat|talk|control|schedule|practi[cs]e|master|play|host|deploy|test|analy[sz]e|compare|follow) (?:an?|the|with|in|on|any|every|better|more|new) )/i;

/** "tools", "agencies", but not "business" or "lens". */
export const isPlural = (s: string) => /[^isu]s$/i.test(s) && !/\b(lens|sms|saas|ios|gps|cms|dns|always|canvas|analytics)$/i.test(s);
/** Decides how a buyer would ask: "which is easiest to start with" makes no sense for a dentist or for soap. */
export const kindOf = (category: string): "tool" | "service" | "goods" => {
  const head = category.replace(/ (for|in|with) .*$/i, "").trim();
  return TOOL.test(head) ? "tool" : SERVICE.test(head) ? "service" : isPlural(head) || GOODS.test(head) ? "goods" : "tool";
};

/** Title Case → lower case; names such as "Google Analytics" in a normal sentence, and "SMS", stay. */
const NAMES = /^(Mac|Windows|Linux|Android|Reddit|Chrome|Google|Slack|Notion|Shopify|Stripe|Excel|Figma|Instagram|Facebook|Amazon|Etsy|Twitter|Telegram|Discord|Gmail|Outlook|Apple|Python|React|Rust|India|Indian|English|European|American|Italian|French|Japanese|Chinese|Mexican|Spanish|German)$/;
function unTitle(s: string): string {
  const words = s.split(" ");
  const sentence = words.slice(1).some((w) => /^[a-z]{4,}/.test(w));
  return words.map((w, i) => (!NAMES.test(w) && /^\(?[A-Z][a-z'’-]*(?:-[A-Z]?[a-z]+)*,?$/.test(w) && (!sentence || (i === 0 && !/^[A-Z]/.test(words[1] ?? ""))) ? w.toLowerCase() : w)).join(" ");
}

function people(text: string | undefined): string | undefined {
  const s = text?.replace(/^(professional|modern) (?=\w+ \w)/i, "").trim() ?? "";
  return s && s.split(" ").length <= 5 && PEOPLE.test(s) && !/^(the\b|firms$|companies$|professionals$)|\b(you|your|our|all|every|any)\b/i.test(s) ? unTitle(s) : undefined;
}

/** One phrase, such as a title without the brand: "Free invoicing software for freelancers". `goods`: a plain list of things counts too. */
function read(phrase: string, goods: boolean): Offer | undefined {
  let s = phrase.replace(/[®™©✓]/g, "").replace(/\s+/g, " ").trim();
  if (/\b(few|products? in)\b/i.test(s.slice(0, 40))) return undefined;
  const oneOf = /^one of the\b/i.test(s);
  const buy = /^(buy|shop|order)\b/i.test(s);
  if (DOING.test(s)) return undefined;
  s = s.replace(PRAISE, "");
  const full = s;
  // What it is ends where the page starts to explain it.
  s = s.split(/[.!?;()]|\s(?:that|which|who|where|when|to|built|used|made|designed|with|by|from|you|we|building|helping|offering|trusted|loved|so|as|near|across|on|at|your)\s/i)[0];
  const [, before, rest = ""] = /^(.*?)(?=\s(?:for|in)\s|$)(.*)$/i.exec(s) ?? [];
  const place = / in ((?:[A-Z][\p{L}.'’-]*)(?:,? (?:[A-Z][\p{L}.'’-]*))*)/u.exec(rest)?.[1];
  const forWhat = / for ([^,|]+?)(?= in [A-Z]|$)/.exec(rest)?.[1]?.trim();
  let category = unTitle((before ?? "").replace(/[\s,&-]+$/, "").trim());
  if (oneOf && isPlural(category)) category = category.replace(/ies$/i, "y").replace(/s$/i, "");
  const words = category.split(" ").length;
  if (words > 8 || category.length < 5 || VAGUE.test(category) || /\bmost\b|(?<!\b(?:men|women|kid|kids|children|baby|babies))['’]s?\s/i.test(category) || /\b(your|you|our|we|my|us)\b/i.test(category) || /^\w+ing\s+\w+s$/i.test(category) && !TOOL.test(category) && !SERVICE.test(category)) return undefined;
  const sold = TOOL.test(category) || SERVICE.test(category);
  if (!sold && !(goods && words >= 2 && (buy || isPlural(category) || GOODS.test(category)))) return undefined;
  // Without "software", "agency" or the like, it has to look like a list of things: "vinyl signs & graphics".
  const things = category.split(/, | & | and /);
  const plain = things.filter((p) => isPlural(p) || GOODS.test(p)).length;
  if (!sold && (buy ? plain * 2 <= things.length : plain < things.length)) return undefined;
  if (words === 1 && !SERVICE.test(category)) return undefined;
  const audience = people(forWhat);
  const purpose = forWhat && !audience && s.length === full.length && !/ly$/i.test(forWhat) && forWhat.split(" ").length <= 3 && !/\b(you|your|our|people|everyone|both|all|free|every|any|modern|businesses)\b/i.test(forWhat) ? ` for ${unTitle(forWhat)}` : "";
  if (!sold && !buy && purpose) return undefined; // "live updates for apps" is nothing you can buy
  return { category: category + purpose, audience, place: place && !NO_PLACE.test(place) && kindOf(category) !== "tool" ? place.replace(/[.,]$/, "") : undefined };
}

export function offerOf(p: Page): Offer | undefined {
  if (!p.english) return undefined; // the questions are in English
  const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const own = [bare(p.name), bare(p.host), bare(p.host.split(".")[0])].filter((n) => n.length > 1);
  const parts = `${p.pageTitle} | ${p.tagline ?? ""}`.split(/\s*[|·•»]\s*|\s+[–—-]\s+|:\s+/).filter((s) => s && !own.includes(bare(s)));
  // "Haldiram's online store": the brand says nothing to someone who doesn't know it.
  const named = (o: Offer | undefined) => (o && own.some((n) => n.length > 3 && bare(o.category).includes(n)) ? undefined : o);
  const what = /\b(?:is|are) ((?:an?|the|your|one of the) .+)/i.exec(/\bnot an? |guarantee/i.test(p.what ?? "") ? "" : p.what ?? "")?.[1]; // a disclaimer describes nothing
  const opening = /^(?:an?|the) .+/i.exec(p.metaDescription)?.[0];
  // A word such as "software" or "agency" is the surest, first in the title, then in what the page says it is.
  const firstOf = (list: string[], goods: boolean) => { for (const x of list) { const o = named(read(x, goods)); if (o) return o; } };
  // "Password Manager, Secrets and Access": the first thing named is the main one.
  const heads = parts.flatMap((x) => (/, | & /.test(x) ? [x.split(/, | & /)[0]] : []));
  const sentence = what ? [what, what.split(",")[0]] : [];
  const found = firstOf([...parts, ...sentence, ...heads], false) ?? firstOf(parts, true) ?? firstOf(opening ? [opening] : [], false);
  if (!found) return undefined;
  const said = (s: string | undefined) => people(/\bfor ([\p{L}\d -]+?)(?= to | who | that | in | across | and |[.,!]|$)/iu.exec(s ?? "")?.[1]);
  const asPlace = kindOf(found.category) === "tool" ? undefined : found.place;
  return { category: found.category, audience: / for /.test(found.category) ? undefined : found.audience ?? said(what) ?? (/^(made|built|perfect|designed) for/i.test(p.audience ?? "") ? said(p.audience) : undefined), place: asPlace };
}

/** What a buyer would ask who has never heard of the product. */
export function buyerQuestions({ category, audience = "", place = "" }: Offer): string[] {
  const clean = (s: string) => s.trim().replace(/\s+/g, " ").replace(/[?.!]+$/, "");
  const what = clean(category);
  const who = clean(audience).replace(/^for\s+/i, "");
  const where = clean(place).replace(/^(in|near)\s+/i, "");
  const inPlace = where ? ` in ${where}` : "";
  const forWho = who ? ` for ${who}` : "";
  const many = isPlural(what.replace(/ (for|in|with) .*$/i, ""));
  const [is, has] = many ? ["are", "have"] : ["is", "has"];
  const kind = kindOf(what);
  if (kind === "service") {
    return [
      `What ${is} the best ${what}${inPlace}${forWho}?`,
      `Which ${what}${inPlace} ${has} the best reviews?`,
      `Which ${what}${inPlace} ${is} good value for money${forWho}?`,
      `I am looking for ${many ? "" : /^[aeiou]/i.test(what) ? "an " : "a "}${what}${inPlace}. Which ones should I compare?`,
      `Which newer or smaller ${what}${inPlace} ${is} worth a look?`,
    ];
  }
  if (kind === "goods") {
    // "Laundry sheets & floor cleaner sheets" are two things to buy, and people ask for one at a time.
    const parts = what.split(/ & | and /);
    const things = parts.length === 2 && parts.every((p) => p.includes(" ")) ? parts : [what];
    const thing = (i: number) => things[i % things.length];
    return [
      `Which brand makes the best ${thing(0)}${forWho}?`,
      `Which brand makes the best ${things.length > 1 ? thing(1) : `value for money ${thing(0)}`}${forWho}?`,
      `Where can I buy good ${thing(0)} online${inPlace}?`,
      `Which brand of ${thing(1)} has the best reviews?`,
      `Which newer brand of ${thing(0)} is worth trying${inPlace}?`,
    ];
  }
  return [
    `What ${is} the best ${what}${forWho}?`,
    `Which ${what} ${is} the easiest to start with${forWho}?`,
    `What ${is} ${many || /software( for .*)?$/i.test(what) ? "" : "a "}good free or low-cost ${what}${forWho}?`,
    `Which newer ${what} ${is} worth trying${forWho}?`,
    `Which ${what} ${many ? "give" : "gives"} the best value for money${forWho}?`,
  ];
}
