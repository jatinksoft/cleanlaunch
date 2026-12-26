/**
 * Create (or refresh) Launchevo email templates in Resend and publish them, in the current design.
 *   Campaign templates only:  npx tsx --conditions=react-server --env-file=.env.local scripts/push-campaign-templates.ts
 *   Every template:           npx tsx --conditions=react-server --env-file=.env.local scripts/push-campaign-templates.ts --all
 * Uses the Resend key from /admin/email (falls back to RESEND_API_KEY). Overwrites templates with the same alias (cl-…).
 */
import { resendManagementKey, resetTemplate } from "@/lib/resend-templates";
import { TEMPLATE_IDS, type TemplateId } from "@/lib/email-templates";

const CAMPAIGN: TemplateId[] = ["campaign-announcement", "campaign-waitlist-invite", "campaign-launch-invite", "campaign-whats-new", "campaign-offer"];

async function main() {
  // The same key the app sends with (/admin/email, else RESEND_API_KEY), so templates land in that Resend account.
  const key = await resendManagementKey();
  if (!key) throw new Error("No Resend key: set it in /admin/email or RESEND_API_KEY.");
  const ids = process.argv.includes("--all") ? TEMPLATE_IDS : CAMPAIGN;
  const failed: string[] = [];
  for (const id of ids) {
    try {
      await resetTemplate(key, id);
      console.log("published", `cl-${id}`);
    } catch (e) {
      failed.push(id);
      console.error("FAILED", id, e instanceof Error ? e.message : e);
    }
    await new Promise((r) => setTimeout(r, 600)); // Resend: ~2 requests a second (create + publish)
  }
  console.log(`done: ${ids.length - failed.length} published, ${failed.length} failed`);
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
