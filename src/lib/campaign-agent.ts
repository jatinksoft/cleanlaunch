import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { BASE_FIELDS, AUTO_VARS, SOURCES, type CampaignTemplate } from "@/lib/campaigns";

/**
 * Campaign agent: turns an admin's plain-language request ("send the launch invite to everyone on the
 * waitlist, first 200 only") into a campaign plan the admin then reviews in the form. It only plans;
 * nothing is sent until the admin presses Send. One Messages API call with a structured output.
 */

const PlanSchema = z.object({
  name: z.string().describe("Short internal campaign name"),
  sources: z.array(z.enum(SOURCES)).describe("Audiences to include"),
  limit: z.number().int().nullable().describe("Maximum recipients, or null for everyone"),
  templateAlias: z.string().describe("Alias of one of the listed templates, exactly as given; empty if none fits"),
  variables: z
    .array(
      z.object({
        key: z.string().describe("Template variable name"),
        kind: z.enum(["static", "field"]).describe("static = same text for everyone; field = taken from each recipient"),
        value: z.string().describe("The text (static) or the field name (field)"),
      }),
    )
    .describe("A value for each template variable you can fill"),
  notes: z.string().describe("One to three short sentences for the admin: what you assumed and anything they must still fill in or check"),
});
export type CampaignPlan = z.infer<typeof PlanSchema>;

const SYSTEM = `You plan email campaigns for Launchevo, a weekly launch platform for makers. An admin describes a campaign in plain language (often Hinglish: a mix of Hindi and English). You return a plan; the admin reviews and edits it in a form before anything is sent, so never claim that you sent anything.

Audiences:
- waitlist: confirmed people on the pre-launch waitlist
- newsletter: confirmed newsletter subscribers
- users: registered users who have not turned off emails
- csv: a list the admin pastes; include it only when they mention their own list, a CSV or specific addresses

Pick exactly one template from the list, using its alias as given. If none fits, leave templateAlias empty and say so in notes. The "Join the waitlist" template is for people who are not on the waitlist yet, so never pair it with the waitlist audience; its JOIN_URL is the site's /launch page.

Variables: give a value for each variable of the chosen template, except ${AUTO_VARS.join(", ")}, which the system fills. Use kind "field" with one of the per-recipient fields when the value differs per person (for example NAME), and kind "static" with the exact text otherwise. A variable ending in _TXT is the plain-text subject copy of the variable with the same name without _TXT; give both the same value. Write static copy in clear, friendly English unless the admin asks for another language. If a value depends on something the admin did not say (a link, a date, a price), leave it empty and mention it in notes; never invent links, prices, dates or facts.

Set limit only when the admin asks for a number of people. Keep notes short.`;

export async function planCampaign(
  instruction: string,
  ctx: { templates: CampaignTemplate[]; counts: Record<string, number>; csvColumns: string[] },
): Promise<{ plan?: CampaignPlan; error?: string }> {
  if (!process.env.ANTHROPIC_API_KEY) return { error: "Add ANTHROPIC_API_KEY in Vercel (and .env.local) to use the campaign agent." };
  const client = new Anthropic();
  const context = {
    audiences: ctx.counts,
    per_recipient_fields: [...BASE_FIELDS, ...ctx.csvColumns],
    templates: ctx.templates.map((t) => ({ alias: t.alias, name: t.name, subject: t.subject, variables: t.variables.map((v) => v.key) })),
  };
  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `<context>\n${JSON.stringify(context, null, 2)}\n</context>\n\n<request>\n${instruction}\n</request>`,
        },
      ],
      output_config: { format: betaZodOutputFormat(PlanSchema) },
    });
    if (response.stop_reason === "refusal") return { error: "The agent declined this request. Rephrase it or fill the form yourself." };
    if (response.stop_reason === "max_tokens" || !response.parsed_output) return { error: "The agent could not finish a plan. Try a shorter request." };
    return { plan: response.parsed_output };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { error: "ANTHROPIC_API_KEY is not valid." };
    if (e instanceof Anthropic.RateLimitError) return { error: "The agent is busy (rate limit). Try again in a minute." };
    if (e instanceof Anthropic.APIError) {
      console.error("[campaign-agent]", e.status, e.message);
      return { error: `The agent failed (${e.status ?? "network"}). Fill the form yourself or retry.` };
    }
    console.error("[campaign-agent]", e);
    return { error: "The agent failed. Fill the form yourself or retry." };
  }
}
