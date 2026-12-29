/** The tools an admin can switch to paid. Shared by the server (which locks) and the admin form (which explains). */
export const PAID_TOOLS = {
  "seo-growth-kit": { name: "SEO growth kit, SEO report and AI report", free: "scores, first 5 fixes and their current files", locked: "full fix list and all improved files" },
  "ai-seo-kit": { name: "AI SEO kit", free: "score, what AI understands and first 3 fixes", locked: "other fixes, ready files and prompts" },
  "ai-visibility-checker": { name: "AI visibility checker", free: "score and how often AI names them", locked: "place per question, competitors, sources and next steps" },
  "ai-website-battle": { name: "AI website battle", free: "scores of both websites, the winner and one lost point", locked: "every lost point, its fix and the full comparison" },
  "website-checker": { name: "Website launch checker", free: "score and first 3 fixes", locked: "all other checks and fixes" },
} as const;
export type PaidTool = keyof typeof PAID_TOOLS;
export const isPaidTool = (v: unknown): v is PaidTool => typeof v === "string" && Object.hasOwn(PAID_TOOLS, v);

/** The growth kit contains the results of these two, so locking one of them alone would leave its answers open there. */
const IN_GROWTH_KIT: readonly PaidTool[] = ["ai-seo-kit", "website-checker"];
export const isLocked = (paid: readonly PaidTool[], tool: PaidTool) => paid.includes(tool) || (tool === "seo-growth-kit" && IN_GROWTH_KIT.some((t) => paid.includes(t)));
