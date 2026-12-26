/** What the SEO dashboard looks at. The page lists these before a check; the server fills them in. */
export const SEO_CARDS = [
  { id: "index", kind: "site", name: "Google listing", hint: "Can search engines find and list you" },
  { id: "pages", kind: "site", name: "Your other pages", hint: "Broken links, repeated titles, empty pages" },
  { id: "speed", kind: "site", name: "Speed and mobile", hint: "How your server and page treat visitors" },
  { id: "robots", kind: "file", name: "robots.txt", hint: "Which crawlers may read your site" },
  { id: "sitemap", kind: "file", name: "sitemap.xml", hint: "The list of your public pages" },
  { id: "llms", kind: "file", name: "llms.txt", hint: "A short guide to your site for AI tools" },
  { id: "llmsFull", kind: "file", name: "llms-full.txt", hint: "Your main pages as plain text" },
  { id: "facts", kind: "file", name: "facts.json", hint: "Key facts about your business" },
  { id: "title", kind: "page", name: "Meta title", hint: "Your headline in search results" },
  { id: "description", kind: "page", name: "Meta description", hint: "The summary under your headline" },
  { id: "content", kind: "page", name: "Page content", hint: "Headings, images, links and clear answers" },
  { id: "tags", kind: "page", name: "Share tags", hint: "How links to this page look" },
  { id: "schema", kind: "page", name: "Schema", hint: "Facts about you that machines can read" },
  { id: "faq", kind: "page", name: "Questions and answers", hint: "Answers AI can quote from your page" },
] as const;
export type SeoCardId = (typeof SEO_CARDS)[number]["id"];
