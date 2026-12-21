import type { IconName } from "@/components/icon";

/**
 * Every free tool, in display order. This list drives the /tools page, the tool pages, their
 * metadata and structured data, the sitemap and llms.txt. To add a tool: add an entry here and its
 * component in components/tools/tool-runner.tsx (the compiler asks for it).
 */

/** Stages of the countdown to launch day. */
export const TOOL_GROUPS = {
  check: { title: "Find the problems", daysBefore: 7 },
  create: { title: "Add what's missing", daysBefore: 3 },
  launch: { title: "Get the words out", daysBefore: 1 },
} as const;

type ToolEntry = {
  slug: string;
  group: keyof typeof TOOL_GROUPS;
  icon: IconName;
  /** Short name for cards, links and the page heading. */
  name: string;
  /** One line for cards and under the heading. */
  summary: string;
  /** A short line of real output, shown next to the tool in lists. */
  sample: string;
  /** Search result title and description. */
  seo: { title: string; description: string };
  faq: readonly (readonly [question: string, answer: string])[];
  related: readonly string[];
};

export const TOOLS = [
  {
    slug: "website-checker",
    group: "check",
    icon: "gauge",
    name: "Website launch checker",
    summary: "Score your page on search, sharing, trust and AI readiness, with a fix for each gap.",
    sample: "score 92/100",
    seo: { title: "Website launch checker: free SEO and readiness score", description: "Check any page for titles, share tags, sitemap, HTTPS, structured data and llms.txt. Get a score and a clear fix for each problem. Free, no account." },
    faq: [
      ["What does the score mean?", "It is the share of checks your page passes, out of 100. Being visible to search engines, having a title and using HTTPS count the most. It measures setup, not how well you will rank."],
      ["Does it check my whole website?", "No. It reads the one page you enter, plus robots.txt, sitemap.xml and llms.txt from the same site. Check your most important pages one by one."],
      ["Why does it miss something I can see on my page?", "It reads the HTML your server sends, without running JavaScript. Many search and AI crawlers work the same way, so content that only appears later may be missed by them too."],
    ],
    related: ["link-preview-checker", "meta-tag-generator", "robots-txt-generator"],
  },
  {
    slug: "link-preview-checker",
    group: "check",
    icon: "linkCard",
    name: "Link preview checker",
    summary: "See how your link looks when someone shares it, and which tags are missing.",
    sample: "og:image missing",
    seo: { title: "Link preview checker: test your Open Graph tags", description: "Preview how your link looks on X, LinkedIn, Slack and WhatsApp. Check og:title, og:image and twitter:card tags for free." },
    faq: [
      ["What size should my share image be?", "1200 × 630 pixels works in almost every app. Keep the file under 1 MB, and keep text away from the edges because some apps crop it."],
      ["I fixed my tags, but the old preview still shows. Why?", "Apps keep a copy of the preview for hours or days. LinkedIn's Post Inspector and Facebook's Sharing Debugger can refresh theirs."],
      ["Will every app look exactly like this preview?", "No. Each app has its own layout and cuts text at a different length. The title, text and image come from the same tags everywhere."],
    ],
    related: ["meta-tag-generator", "website-checker", "utm-link-builder"],
  },
  {
    slug: "redirect-checker",
    group: "check",
    icon: "redirect",
    name: "Redirect checker",
    summary: "Follow a link hop by hop and find slow chains, wrong types and dead ends.",
    sample: "301 → 302 → 200",
    seo: { title: "Redirect checker: trace every hop of a link", description: "See each redirect between a link and its final page, with status codes and response times. Find chains, temporary redirects and broken ends." },
    faq: [
      ["What is the difference between 301 and 302?", "301 (and 308) says the page moved for good, so search engines switch to the new address. 302 (and 307) says the move is temporary, so they may keep the old one."],
      ["How many redirects are too many?", "One is fine. With two or more, send the first address straight to the final page: every hop adds a delay."],
      ["Why does the check start at http://?", "When you leave out https://, we start with http:// so you can see whether visitors are moved to the secure version."],
    ],
    related: ["website-checker", "utm-link-builder", "email-domain-checker"],
  },
  {
    slug: "email-domain-checker",
    group: "check",
    icon: "mailCheck",
    name: "Email domain checker",
    summary: "Check SPF, DKIM, DMARC and MX so your launch emails don't land in spam.",
    sample: "dmarc: p=none",
    seo: { title: "Email domain checker: SPF, DKIM, DMARC and MX", description: "Check your domain's email records and learn how to fix them, so sign-up and launch emails reach the inbox. Free, no account." },
    faq: [
      ["What do SPF, DKIM and DMARC do?", "SPF lists the servers that may send for your domain. DKIM signs each message. DMARC tells receivers what to do when both fail."],
      ["Why can't you always find my DKIM key?", "A DKIM key sits under a name your email provider chooses, and those names can't be listed. We try the common ones. Your provider's dashboard has the final answer."],
      ["Do good records guarantee the inbox?", "No. They are the entry ticket. Receivers also look at your sending history, your content and how many people mark you as spam."],
    ],
    related: ["website-checker", "launch-checklist", "redirect-checker"],
  },
  {
    slug: "meta-tag-generator",
    group: "create",
    icon: "searchResult",
    name: "Meta tag generator",
    summary: "Write your title and description, preview the search result, and copy the tags.",
    sample: "<title>Acme</title>",
    seo: { title: "Meta tag generator with search result preview", description: "Create title, description, Open Graph and X card tags with a live search preview and length guide. Copy clean HTML for your site." },
    faq: [
      ["Where do I paste the tags?", "Inside the <head> of your page. In a framework such as Next.js or Nuxt, put the same values in its metadata settings instead."],
      ["Will Google show exactly this title and description?", "Often, but not always. Google may rewrite either one when it thinks other text on your page fits the search better."],
    ],
    related: ["link-preview-checker", "faq-schema-generator", "copy-checker"],
  },
  {
    slug: "robots-txt-generator",
    group: "create",
    icon: "robot",
    name: "robots.txt generator",
    summary: "Choose what search engines and AI crawlers may read, then copy the file.",
    sample: "Disallow: /admin",
    seo: { title: "robots.txt generator with AI crawler controls", description: "Create a robots.txt file. Allow AI search while blocking AI training, hide private paths and link your sitemap." },
    faq: [
      ["Can I block AI training but stay in AI answers?", "Yes. Companies use separate crawlers for training (such as GPTBot) and for search answers (such as OAI-SearchBot). Block the first group and allow the second."],
      ["Does robots.txt keep a page private?", "No. It is a request that well-behaved crawlers follow, and anyone can read the file. Protect private pages with a login."],
      ["Where does the file go?", "At the root of your domain: https://example.com/robots.txt. Each subdomain needs its own."],
    ],
    related: ["llms-txt-generator", "website-checker", "faq-schema-generator"],
  },
  {
    slug: "llms-txt-generator",
    group: "create",
    icon: "fileSpark",
    name: "llms.txt generator",
    summary: "Give AI assistants a short guide to your product and your key pages.",
    sample: "# Acme",
    seo: { title: "llms.txt generator for AI assistants", description: "Create an llms.txt file that tells AI assistants what your product is and which pages matter. Fill in a form and copy or download it." },
    faq: [
      ["What is llms.txt?", "A short text file at the root of your site that describes it in plain language and links to key pages. It is a community proposal, described at llmstxt.org."],
      ["Do AI assistants really use it?", "Some tools read it, and none of the big ones promise to. It takes a few minutes to add, so treat it as a small extra and not as a ranking trick."],
    ],
    related: ["robots-txt-generator", "faq-schema-generator", "website-checker"],
  },
  {
    slug: "faq-schema-generator",
    group: "create",
    icon: "faq",
    name: "FAQ schema generator",
    summary: "Turn questions and answers into structured data that machines can read.",
    sample: '"FAQPage"',
    seo: { title: "FAQ schema generator: JSON-LD in one minute", description: "Turn your questions and answers into valid FAQPage JSON-LD. Copy the script tag and paste it into your page." },
    faq: [
      ["Will my FAQ show up in Google results?", "Probably not. Google shows FAQ results for very few sites, if any. The data can still help machines understand your page."],
      ["Do the questions have to be on my page?", "Yes. Only mark up questions and answers that visitors can read on the same page."],
    ],
    related: ["meta-tag-generator", "llms-txt-generator", "website-checker"],
  },
  {
    slug: "utm-link-builder",
    group: "launch",
    icon: "linkTag",
    name: "UTM link builder",
    summary: "Tag your launch links so analytics shows which post brought each visitor.",
    sample: "?utm_source=x",
    seo: { title: "UTM link builder for launch campaigns", description: "Create clean UTM links for X, LinkedIn, Reddit, newsletters and launch sites, so your analytics shows where every visitor came from." },
    faq: [
      ["Which UTM tags do I need?", "Source, medium and campaign. Source is where the link sits (linkedin), medium is the kind of channel (social), and campaign is your launch name."],
      ["Should I tag links inside my own site?", "No. An internal UTM link starts a new visit in some analytics tools and hides where the person really came from."],
    ],
    related: ["copy-checker", "launch-checklist", "redirect-checker"],
  },
  {
    slug: "copy-checker",
    group: "launch",
    icon: "textCheck",
    name: "Launch copy checker",
    summary: "Check length limits, reading level and repeated words before you post.",
    sample: "58/60 characters",
    seo: { title: "Launch copy checker: length, readability, keywords", description: "Paste a tagline, post or description. See word count, reading time, reading level, top words and which platform limits it fits." },
    faq: [
      ["Is my text saved or sent anywhere?", "No. Everything is calculated in your browser."],
      ["What reading score should I aim for?", "60 or higher reads easily for most adults. The score only fits English text, and it needs a few sentences to be useful."],
    ],
    related: ["meta-tag-generator", "utm-link-builder", "launch-checklist"],
  },
  {
    slug: "launch-checklist",
    group: "launch",
    icon: "checklist",
    name: "Launch checklist",
    summary: "Work through the steps from the week before to the week after. Progress is saved.",
    sample: "3 of 23 done",
    seo: { title: "Product launch checklist: week before to week after", description: "An interactive launch checklist for makers: site, email, listing, launch day and follow-up. Your progress is saved in your browser." },
    faq: [
      ["Where is my progress saved?", "In this browser, on this device. Nothing is sent to us, and clearing your browser data resets the list."],
      ["Which day is best for a launch?", "On Launchevo each board runs Monday to Sunday (UTC), so launching early in the week gives your product more days to collect upvotes."],
    ],
    related: ["website-checker", "utm-link-builder", "copy-checker"],
  },
  {
    slug: "sitemap-generator",
    group: "create",
    icon: "fileSpark",
    name: "Sitemap generator",
    summary: "List your pages and get a sitemap.xml file that search engines can read.",
    sample: "<urlset>",
    seo: { title: "Sitemap generator: create sitemap.xml online", description: "Paste your page addresses and download a valid sitemap.xml. Add the last-change date, remove duplicates and submit it to search engines. Free, no account." },
    faq: [
      ["Where does sitemap.xml go?", "At the root of your domain: https://example.com/sitemap.xml. Then add its address to your robots.txt and submit it in Google Search Console."],
      ["How many pages can one sitemap hold?", "Up to 50,000 addresses. For more pages, split them into several sitemaps."],
      ["Does a sitemap make Google rank me higher?", "No. It helps search engines find your pages faster. It does not change where they rank."],
    ],
    related: ["robots-txt-generator", "website-checker", "slug-cleaner"],
  },
  {
    slug: "schema-generator",
    group: "create",
    icon: "faq",
    name: "Product schema generator",
    summary: "Describe your product or company in structured data that machines can read.",
    sample: '"SoftwareApplication"',
    seo: { title: "Product and Organization schema generator (JSON-LD)", description: "Create JSON-LD for a product, an app or a company. Fill in a short form, copy the script tag and paste it into your page. Free, no account." },
    faq: [
      ["Where do I paste the code?", "Inside the <head> or the <body> of the page it describes. In a framework such as Next.js, render it as a script tag in the page component."],
      ["Which type should I pick?", "Pick Software or app for a web app or a mobile app, Product for something you sell as a product, and Company for your homepage or about page."],
      ["Will this add stars or prices to my Google result?", "Not on its own. Google decides what to show. The data helps search engines and AI assistants understand your page."],
    ],
    related: ["faq-schema-generator", "meta-tag-generator", "website-checker"],
  },
  {
    slug: "share-image-maker",
    group: "create",
    icon: "image",
    name: "Share image maker",
    summary: "Make a 1200 × 630 image for link previews, and download it as a PNG.",
    sample: "1200 × 630 px",
    seo: { title: "Share image maker: Open Graph image in 1200 × 630", description: "Create a link preview image for X, LinkedIn and Slack. Add a title, a subtitle and your colours, then download a PNG. It runs in your browser." },
    faq: [
      ["Is my image uploaded anywhere?", "No. The image is drawn in your browser and nothing is sent to us."],
      ["How do I use the image?", "Upload the PNG to your site, then point your og:image tag at its full https:// address. The meta tag generator writes the tags for you."],
      ["Why is my title cut off?", "Long titles are limited to three lines. Shorten the title so it stays readable when the preview is small."],
    ],
    related: ["link-preview-checker", "meta-tag-generator", "launch-post-writer"],
  },
  {
    slug: "legal-page-starter",
    group: "create",
    icon: "fileSpark",
    name: "Privacy policy and terms starter",
    summary: "Answer a few questions and get a plain-language privacy policy and terms to edit.",
    sample: "Privacy Policy",
    seo: { title: "Privacy policy and terms of service starter template", description: "Create a first draft of a privacy policy and terms of service for your product from a short form. Plain language, free to copy. Not legal advice." },
    faq: [
      ["Is this legal advice?", "No. These are starting templates. Have a lawyer check them, especially if you have users in the EU, the UK or California."],
      ["Do I need both pages?", "If you collect any personal data, even just an email address, you need a privacy policy. Terms of service are not required everywhere, but they set the rules for using your product."],
      ["Is my information saved?", "No. Everything is written in your browser."],
    ],
    related: ["website-checker", "launch-checklist", "email-domain-checker"],
  },
  {
    slug: "slug-cleaner",
    group: "launch",
    icon: "linkTag",
    name: "Slug and link cleaner",
    summary: "Turn a title into a clean URL slug, and strip tracking tags from a link.",
    sample: "my-first-launch",
    seo: { title: "URL slug generator and tracking link cleaner", description: "Turn any title into a clean URL slug, and remove utm_source, fbclid, gclid and other tracking tags from a link. Free, runs in your browser." },
    faq: [
      ["What makes a good slug?", "Lowercase words joined by hyphens, with no symbols. Three to five words that match the page title usually work best."],
      ["Which tags does the cleaner remove?", "Tags that only track where a click came from, such as utm_*, fbclid, gclid, msclkid and mc_cid. Other parts of the link stay as they are."],
      ["Should I change the slug of a live page?", "Only if you must. If you do, add a 301 redirect from the old address to the new one."],
    ],
    related: ["utm-link-builder", "redirect-checker", "sitemap-generator"],
  },
  {
    slug: "launch-post-writer",
    group: "launch",
    icon: "textCheck",
    name: "Launch post writer",
    summary: "Fill in a few lines and get drafts for X, LinkedIn, Reddit and your first comment.",
    sample: "Today I'm launching Acme",
    seo: { title: "Launch post writer: X, LinkedIn and Reddit drafts", description: "Write your launch posts in a minute. Answer a few questions and get a post for X, LinkedIn and Reddit, plus a first comment for your listing." },
    faq: [
      ["Can I post these drafts as they are?", "They are a starting point. Add one real detail, like a number or a story from the build, so your post sounds like you."],
      ["Why does the X post stop at 280 characters?", "That is the limit for most accounts. We shorten the draft so it fits, and the counter shows how long it is."],
      ["Is my text saved or sent anywhere?", "No. The drafts are written in your browser."],
    ],
    related: ["copy-checker", "utm-link-builder", "launch-checklist"],
  },
  {
    slug: "launch-date-planner",
    group: "launch",
    icon: "checklist",
    name: "Launch date planner",
    summary: "Pick your launch day and get every step of the launch checklist with a date.",
    sample: "Mon 12 Jan",
    seo: { title: "Launch date planner: a dated plan for your launch", description: "Choose a launch date and get a day-by-day plan, from the week before to the week after. Free, no account." },
    faq: [
      ["How are the dates worked out?", "Each step is set a fixed number of days before or after the launch day. If a date does not fit your week, move the task yourself."],
      ["Can I tick off steps?", "Not here. Use the launch checklist for that. It saves your progress in your browser."],
    ],
    related: ["launch-checklist", "launch-post-writer", "utm-link-builder"],
  },
  {
    slug: "pricing-copy-checker",
    group: "check",
    icon: "textCheck",
    name: "Pricing page checker",
    summary: "Paste your pricing text and see which key pieces are missing.",
    sample: "6 of 8 covered",
    seo: { title: "Pricing page checker: is anything missing?", description: "Paste your pricing page text and check for a visible price, billing period, free plan, refund terms, a clear call to action and more. Free, in your browser." },
    faq: [
      ["Does it judge my prices?", "No. It only checks that the page covers what visitors look for, such as the price, how often you charge and how to cancel."],
      ["Is my text saved or sent anywhere?", "No. The check runs in your browser."],
      ["Why does it say something is missing when it is on my page?", "It looks for common words, so unusual wording can be missed. Treat it as a quick prompt, not a verdict."],
    ],
    related: ["copy-checker", "website-checker", "legal-page-starter"],
  },
  {
    slug: "keyword-density-checker",
    group: "check",
    icon: "textCheck",
    name: "Keyword density checker",
    summary: "Paste your text and see which words and phrases you repeat most.",
    sample: "invoice × 6 · 2.1%",
    seo: { title: "Keyword density checker: find your most repeated words", description: "Paste any text to see your most used words and two and three-word phrases, with counts and percentages. Track one keyword. Free, runs in your browser." },
    faq: [
      ["What is a good keyword density?", "There is no official number. Search engines read meaning, not percentages. If a phrase feels forced when you read the page aloud, use it less."],
      ["Is my text saved or sent anywhere?", "No. The count is made in your browser."],
      ["Why are filler words left out?", "Words like the, and and of say little about your topic. You can turn the filter off to count every word."],
    ],
    related: ["copy-checker", "headline-analyzer", "meta-tag-generator"],
  },
  {
    slug: "robots-txt-tester",
    group: "check",
    icon: "robot",
    name: "robots.txt tester",
    summary: "Paste your robots.txt and see which search and AI crawlers can read a page.",
    sample: "GPTBot: blocked",
    seo: { title: "robots.txt tester: check Googlebot, GPTBot and ClaudeBot", description: "Paste your robots.txt and test any page. See whether Google, Bing, ChatGPT, Claude, Perplexity and other crawlers are allowed or blocked, and by which rule." },
    faq: [
      ["How does it decide if a page is blocked?", "A crawler follows the group that names it most exactly, or the * group if none does. Inside the group, the longest matching rule wins, and Allow wins a tie."],
      ["Does it fetch my live robots.txt?", "No. You paste the file, so you can test changes before you publish them."],
      ["Can I block AI training but allow AI search?", "Yes. They use different crawlers. Block GPTBot, ClaudeBot and Google-Extended for training, and allow OAI-SearchBot, Claude-SearchBot and PerplexityBot so answers can link to you."],
    ],
    related: ["robots-txt-generator", "llms-txt-generator", "website-checker"],
  },
  {
    slug: "qr-code-generator",
    group: "create",
    icon: "linkTag",
    name: "QR code generator",
    summary: "Turn a link into a QR code for posters, stickers and slides. Download PNG or SVG.",
    sample: "qr-code.png",
    seo: { title: "QR code generator: free PNG and SVG, no sign-up", description: "Make a QR code for your website or launch page. Pick colours, download a sharp PNG or a scalable SVG. No account, no expiry, runs in your browser." },
    faq: [
      ["Will the code stop working after a while?", "No. The link is written into the image itself and no one else hosts it. If your link changes, make a new code."],
      ["PNG or SVG?", "PNG works for screens and documents. SVG stays sharp at any size, so use it for print."],
      ["How do I know which printed code got scanned?", "Put a tagged link in the code with the UTM link builder, and your analytics will show the scans."],
    ],
    related: ["utm-link-builder", "share-image-maker", "slug-cleaner"],
  },
  {
    slug: "headline-analyzer",
    group: "launch",
    icon: "textCheck",
    name: "Headline analyzer",
    summary: "Check your headline or tagline for length, clarity and a concrete promise.",
    sample: "5 of 6 checks passed",
    seo: { title: "Headline analyzer: test your tagline or title", description: "Check a headline for length, reader focus, action words, numbers and tone. Get a clear reason for every miss. Free, runs in your browser." },
    faq: [
      ["Does a high score mean a good headline?", "No. It checks common habits of clear headlines. Only your readers can tell you if the idea works."],
      ["Why 60 characters?", "Search engines show about 60 characters of a title. Longer ones are cut off."],
      ["Is my text saved or sent anywhere?", "No. Everything runs in your browser."],
    ],
    related: ["copy-checker", "launch-post-writer", "meta-tag-generator"],
  },
  {
    slug: "email-subject-tester",
    group: "launch",
    icon: "mailCheck",
    name: "Email subject line tester",
    summary: "Preview your subject on a phone and catch spam words before you send.",
    sample: "38 characters",
    seo: { title: "Email subject line tester with phone preview", description: "Test a launch email subject line for length, spam trigger words, shouting and emoji, and see how it looks in a phone inbox. Free, runs in your browser." },
    faq: [
      ["How long should a subject line be?", "Aim for 50 characters or fewer. Phones show only about 35 to 45, so put the main point first."],
      ["Does it guarantee my email avoids spam?", "No. Your sending domain and your history matter more. Check your SPF, DKIM and DMARC with the email domain checker."],
      ["Is my text saved or sent anywhere?", "No. Everything runs in your browser."],
    ],
    related: ["email-domain-checker", "launch-post-writer", "copy-checker"],
  },
] as const satisfies readonly ToolEntry[];

export type ToolSlug = (typeof TOOLS)[number]["slug"];
export type Tool = ToolEntry & { slug: ToolSlug };

export const getTool = (slug: string): Tool | undefined => TOOLS.find((t) => t.slug === slug);
export const relatedTools = (tool: Tool): Tool[] => tool.related.flatMap((s) => getTool(s) ?? []);
