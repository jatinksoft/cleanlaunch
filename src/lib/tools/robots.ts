/** robots.txt rules: which crawler may read which path. Pure, shared by the tester (browser) and the AI SEO kit (server). */

export type RobotsRule = { allow: boolean; pattern: string };
export type RobotsGroup = { agents: string[]; rules: RobotsRule[] };

export function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let afterAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim();
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const value = line.slice(i + 1).trim();
    if (key === "user-agent") {
      if (!current || !afterAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      if (value) current.agents.push(value.toLowerCase());
      afterAgent = true;
    } else {
      if (current && (key === "allow" || key === "disallow")) current.rules.push({ allow: key === "allow", pattern: value });
      afterAgent = false;
    }
  }
  return groups;
}

/**
 * Does a page ask not to be listed? Takes robots meta tags and X-Robots-Tag joined by commas. Whole words only:
 * "max-image-preview:none" is about previews, and "otherbot: noindex" is for another crawler.
 */
export const isNoindex = (directives: string) =>
  directives.toLowerCase().replace(/:\s+/g, ":").split(/[,;\s]+/).some((d) => /^(googlebot:)?(noindex|none)$/.test(d));

/**
 * "*" matches anything and a final "$" anchors the end. Plain string search instead of a RegExp: the
 * pattern comes from someone else's file, and "*a*a*a…" as a regex could hang the server.
 */
export function matchesRobotsPattern(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  if (parts.length === 1) return !anchored || at === path.length;
  const last = anchored ? parts.pop()! : "";
  for (const part of parts.slice(1)) {
    const found = path.indexOf(part, at);
    if (found === -1) return false;
    at = found + part.length;
  }
  return !anchored || (path.endsWith(last) && path.length - last.length >= at);
}

/** The most specific group that names the bot applies, and in it the longest matching rule (Allow wins a tie). */
export function robotsVerdict(groups: RobotsGroup[], bot: string, path: string) {
  const name = bot.toLowerCase();
  const best = groups.flatMap((g) => g.agents).filter((a) => a !== "*" && name.includes(a)).sort((a, b) => b.length - a.length)[0];
  const picked = groups.filter((g) => g.agents.includes(best ?? "*"));
  const win = picked
    .flatMap((g) => g.rules)
    .filter((r) => r.pattern && matchesRobotsPattern(r.pattern, path))
    .sort((a, b) => b.pattern.length - a.pattern.length || Number(b.allow) - Number(a.allow))[0];
  return { allowed: win ? win.allow : true, rule: win, group: best ?? (picked.length ? "*" : null) };
}
