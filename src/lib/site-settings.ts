import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { publicDb } from "@/lib/supabase/public";
import { TAGS } from "@/lib/cache-tags";

export type SiteSettings = { requirePlan: boolean; prelaunch: boolean; launchAt: string | null; updatedAt: string | null; /** For wording only. Access is decided in lib/seo-kit.ts. */ paidTools: string[] };

const DEFAULTS: SiteSettings = { requirePlan: false, prelaunch: false, launchAt: null, updatedAt: null, paidTools: [] };

/**
 * Site-wide switches, cached for every visitor (one tiny row).
 * The admin save expires TAGS.settings; before migration 0020 it falls back to defaults.
 */
export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(TAGS.settings);
  cacheLife("hours");
  const { data, error } = await publicDb.from("site_settings").select("*").maybeSingle(); // "*": works before and after migration 0028
  if (error || !data) {
    if (error && error.code !== "42P01" && error.code !== "PGRST205") console.error("[settings.read]", error.code, error.message);
    return DEFAULTS;
  }
  return {
    requirePlan: Boolean(data.require_plan),
    prelaunch: Boolean(data.prelaunch),
    launchAt: (data.launch_at as string | null) ?? null,
    updatedAt: data.updated_at as string,
    paidTools: (data.paid_tools as string[] | undefined) ?? [],
  };
}
