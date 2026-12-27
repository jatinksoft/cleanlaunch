/**
 * Tiny, dependency-free HTML reader for pages we did not write. One forward pass: every step moves
 * the cursor on, so a hostile page cannot trigger the quadratic backtracking a big regex would.
 */

export type Attrs = Record<string, string>;
export type ScannedHtml = {
  title: string;
  /** Attributes of every occurrence of the requested tags, in document order. "noscript img" = those kept for visitors without JavaScript. */
  tags: (name: string) => Attrs[];
  /** Raw contents of <script type="application/ld+json"> blocks. */
  jsonLd: string[];
  /** How many tags were opened. */
  elements: number;
};

const NAME = /[a-zA-Z][a-zA-Z0-9:-]*/y;
const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
/** Their content is text, not markup. */
const RAW_TEXT: Record<string, RegExp> = { script: /<\/script/gi, style: /<\/style/gi, title: /<\/title/gi, textarea: /<\/textarea/gi };

/** Inside <noscript> these are only a stand-in for what the page's scripts load. */
const STAND_IN = new Set(["img", "iframe", "meta"]);
/** Some sites put their real text in <noscript>. A line that asks for JavaScript is much shorter. */
const holdsText = (inside: string) => readBlocks(inside).blocks.reduce((n, b) => n + b.text.length, 0) >= 300;

export function scanHtml(html: string, wanted: readonly string[]): ScannedHtml {
  const want = new Set(wanted);
  const found = new Map<string, Attrs[]>();
  const jsonLd: string[] = [];
  let title: string | undefined;
  let elements = 0;
  let svgDepth = 0; // an inline <svg> may carry its own <title>
  let inert = 0; // inside <template>: not on the page until a script copies it
  let templateEnds = true;
  let noscript: "" | "text" | "note" = "";
  let noscriptEnds = true;

  let i = 0;
  while ((i = html.indexOf("<", i)) !== -1) {
    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i + 4);
      if (end === -1) break;
      i = end + 3;
      continue;
    }
    if (html.startsWith("</svg", i)) svgDepth = Math.max(0, svgDepth - 1);
    else if (html.startsWith("</template", i)) inert = Math.max(0, inert - 1);
    else if (html.startsWith("</noscript", i)) noscript = "";
    NAME.lastIndex = i + 1;
    const name = NAME.exec(html)?.[0].toLowerCase();
    if (!name) {
      i += 1;
      continue;
    }
    const start = i + 1 + name.length;
    const end = tagEnd(html, start);
    if (end === -1) break;
    i = end + 1;
    if (name === "template") {
      if (!inert) templateEnds &&= html.indexOf("</template", i) !== -1;
      // A shadow root is shown right away.
      if (inert || (templateEnds && !/shadowrootmode/i.test(html.slice(start, end)))) inert += 1;
      continue;
    }
    if (name === "noscript" && !inert && !noscript && noscriptEnds) {
      const until = html.indexOf("</noscript", i);
      noscriptEnds = until !== -1;
      if (noscriptEnds) noscript = holdsText(html.slice(i, until)) ? "text" : "note";
    }
    if (!inert) elements += 1;

    const raw = RAW_TEXT[name];
    const isWanted = want.has(name) && !inert && !(noscript === "note" && name === "h1");
    const attrs = isWanted || name === "script" ? readAttrs(html.slice(start, end)) : undefined;
    if (isWanted && attrs) {
      const key = noscript && STAND_IN.has(name) ? `noscript ${name}` : name;
      const list = found.get(key);
      if (list) list.push(attrs);
      else found.set(key, [attrs]);
    }
    if (name === "svg" && html[end - 1] !== "/") svgDepth += 1;
    if (!raw) continue;

    raw.lastIndex = i;
    const close = raw.exec(html);
    if (!close) break;
    if (name === "title" && title === undefined && svgDepth === 0 && !inert) title = decodeEntities(html.slice(i, close.index));
    if (name === "script" && !inert && attrs?.type?.toLowerCase().split(";")[0].trim() === "application/ld+json") jsonLd.push(html.slice(i, close.index));
    i = close.index;
  }

  return { title: title ?? "", tags: (name) => found.get(name) ?? [], jsonLd, elements };
}

/** Index of the ">" that closes a tag, ignoring any inside quoted attribute values. */
function tagEnd(html: string, from: number): number {
  let quote = "";
  for (let i = from; i < html.length; i++) {
    const c = html[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === ">") return i;
  }
  return -1;
}

function readAttrs(source: string): Attrs {
  const attrs: Attrs = {};
  for (const m of source.matchAll(ATTR)) {
    const key = m[1].toLowerCase();
    if (!(key in attrs)) attrs[key] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return attrs;
}

/** &nbsp; to &yuml;: the names of the characters 160 to 255, in order. */
const LATIN = ("nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest " +
  "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig " +
  "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml").split(" ");
const NAMED = new Map<string, string>([
  ...LATIN.map((n, i): [string, string] => [n, String.fromCharCode(160 + i)]),
  ...Object.entries({
    quot: '"', apos: "'", lt: "<", gt: ">", lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„", lsaquo: "‹", rsaquo: "›", mdash: "—", ndash: "–",
    hellip: "…", trade: "™", bull: "•", euro: "€", larr: "←", rarr: "→", uarr: "↑", darr: "↓", check: "✓", star: "☆", starf: "★", hearts: "♥", minus: "−", infin: "∞",
    ensp: " ", emsp: " ", thinsp: " ", zwnj: "\u200c", zwj: "\u200d", oelig: "œ", OElig: "Œ", scaron: "š", Scaron: "Š",
  }),
]);
/** Old Windows pages number their quotes and dashes 128 to 159; browsers read those as these characters. */
const WINDOWS = "€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ";

export const decodeEntities = (s: string) =>
  s
    .replace(/&([a-z][a-z0-9]{1,7});/gi, (all, n: string) => NAMED.get(n) ?? all)
    .replace(/&#(\d{1,7});/g, (_, n) => codePoint(Number(n)))
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, n) => codePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&") // last, so "&amp;lt;" stays the text "&lt;"
    .replace(/\u00ad/g, "") // a hyphen that shows only at the end of a line
    .replace(/\s+/g, " ")
    .trim();

const codePoint = (n: number) => (n >= 128 && n < 160 ? WINDOWS[n - 128] : n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");

/** First non-empty value per <meta name|property|itemprop>. */
export function metaMap(page: ScannedHtml): Map<string, string> {
  const meta = new Map<string, string>();
  for (const t of page.tags("meta")) {
    const key = (t.property ?? t.name ?? t.itemprop ?? "").toLowerCase();
    if (key && t.content && !meta.has(key)) meta.set(key, decodeEntities(t.content));
  }
  return meta;
}

/* ---------- readable text ---------- */

/** One run of visible text. `tag` is the heading or toggle it sits in, "li", or "p" for everything else. */
export type TextBlock = { tag: string; text: string; /** Inside <nav> or <footer>. */ chrome: boolean };
export type PageText = { blocks: TextBlock[]; links: { href: string; text: string }[]; /** Text was found in <noscript>. */ noscript?: true };

const SKIPPED: Record<string, RegExp> = {
  ...RAW_TEXT, noscript: /<\/noscript/gi, svg: /<\/svg/gi, template: /<\/template/gi, iframe: /<\/iframe/gi, select: /<\/select/gi,
};
const HEADING = /^h[1-6]$/;
const TITLED = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "summary", "button", "dt"]);
const BLOCK = new Set(
  "address article aside blockquote body dd details dialog div dl fieldset figcaption figure footer form header hr label li main nav ol p pre section table tbody td tfoot th thead tr ul".split(" "),
);
const MAX_LINKS = 500;

/**
 * The text a crawler sees without running JavaScript, in order, plus every link. One forward pass
 * like scanHtml, for the same reason: the page is not ours.
 */
export function readBlocks(html: string): PageText {
  const blocks: TextBlock[] = [];
  const links: PageText["links"] = [];
  const unclosed = new Set<string>(); // looked for its end tag once and found none: never search again
  let parts: string[] = [];
  let tag = "p";
  let titled = "";
  let chrome = 0;
  let link: { href: string; parts: string[] } | null = null;
  let noscript: true | undefined;
  let shownUntil = 0; // the end of the <noscript> we are reading

  const add = (text: string) => {
    if (!text) return;
    parts.push(text);
    link?.parts.push(text);
  };
  const flush = (next: string) => {
    const text = parts.length ? decodeEntities(parts.join("")).slice(0, 2000) : "";
    if (text) blocks.push({ tag, text, chrome: chrome > 0 });
    parts = [];
    tag = next;
  };

  let i = 0;
  for (;;) {
    const lt = html.indexOf("<", i);
    add(html.slice(i, lt === -1 ? undefined : lt));
    if (lt === -1) break;
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      if (end === -1) break;
      i = end + 3;
      continue;
    }
    const closing = html[lt + 1] === "/";
    NAME.lastIndex = lt + (closing ? 2 : 1);
    const name = NAME.exec(html)?.[0].toLowerCase();
    if (!name) {
      const markup = closing || html[lt + 1] === "!" || html[lt + 1] === "?";
      if (!markup) add("<"); // "a < b"
      i = lt + 1;
      if (markup) {
        const end = html.indexOf(">", i);
        if (end === -1) break;
        i = end + 1;
      }
      continue;
    }
    const start = lt + (closing ? 2 : 1) + name.length;
    const end = tagEnd(html, start);
    if (end === -1) break;
    i = end + 1;

    const skip = closing ? undefined : SKIPPED[name];
    // A shadow root is shown right away, and so is a <noscript> inside the one we are reading.
    const shown = name === "template" ? /shadowrootmode/i.test(html.slice(start, end)) : name === "noscript" && i < shownUntil;
    if (skip && !shown && html[end - 1] !== "/" && !unclosed.has(name)) {
      skip.lastIndex = i;
      const close = skip.exec(html);
      if (close && name === "noscript" && holdsText(html.slice(i, close.index))) {
        noscript = true;
        shownUntil = close.index;
        flush("p");
      } else if (close) i = close.index;
      else if (RAW_TEXT[name]) break; // the page was cut inside a script: the rest is code, not text
      else unclosed.add(name);
      continue;
    }

    if (name === "a") {
      if (link && links.length < MAX_LINKS) links.push({ href: link.href, text: decodeEntities(link.parts.join("")).slice(0, 120) });
      const href = closing ? undefined : readAttrs(html.slice(start, end)).href;
      link = href ? { href: decodeEntities(href), parts: [] } : null;
    } else if (name === "br") {
      add(" ");
    } else if (TITLED.has(name)) {
      if (!titled || titled === name || (!closing && HEADING.test(titled) && HEADING.test(name))) {
        // Another heading while one is open means the first was never closed.
        flush(closing ? "p" : name);
        titled = closing ? "" : name;
      } else add(" ");
    } else if (BLOCK.has(name)) {
      // "</dt>" may be left out: the answer, or the end of the list, ends the term.
      if (titled === "dt" && (name === "dd" || name === "dl")) titled = "";
      if (titled) add(" "); // <h1><div>One</div><div>line</div></h1>
      else flush(!closing && name === "li" ? "li" : "p");
      if (name === "nav" || name === "footer") chrome = Math.max(0, chrome + (closing ? -1 : 1));
    }
  }
  flush("p");
  return { blocks, links, noscript };
}
