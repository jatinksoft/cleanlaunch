import "server-only";
import { unstable_cache } from "next/cache";
import { publicDb } from "@/lib/supabase/public";
import { TAGS, TTL } from "@/lib/cache-tags";

export type SiteSettings = { requirePlan: boolean; updatedAt: string | null };

const DEFAULTS: SiteSettings = { requirePlan: false, updatedAt: null };

/**
 * Site-wide switches, cached for every visitor (one tiny row).
 * The admin save expires TAGS.settings; before migration 0020 it falls back to defaults.
 */
export const getSiteSettings = unstable_cache(
  async (): Promise<SiteSettings> => {
    const { data, error } = await publicDb.from("site_settings").select("require_plan, updated_at").maybeSingle();
    if (error || !data) {
      if (error && error.code !== "42P01" && error.code !== "PGRST205") console.error("[settings.read]", error.code, error.message);
      return DEFAULTS;
    }
    return { requirePlan: Boolean(data.require_plan), updatedAt: data.updated_at as string };
  },
  ["site-settings:v1"],
  { tags: [TAGS.settings], revalidate: TTL.settings },
);
