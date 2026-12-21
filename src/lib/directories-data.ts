import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { TAGS } from "@/lib/cache-tags";
import { DIRECTORY_COLUMNS, type Directory } from "@/lib/directories";
import { publicDb } from "@/lib/supabase/public";

const missingTable = (code?: string) => code === "42P01" || code === "PGRST205";

/**
 * Active directories for the public pages. Cookie-less client (RLS: only active rows),
 * cached across visitors, expired by admin edits via updateTag(TAGS.directories).
 * On error the page renders an empty board rather than failing.
 */
export async function getDirectories(): Promise<Directory[]> {
  "use cache";
  cacheTag(TAGS.directories);
  cacheLife("hours");
  const query = (columns: string) =>
    publicDb.from("directories").select(columns).order("sort_order", { ascending: true }).order("name", { ascending: true }).limit(1000);
  let { data, error } = await query(DIRECTORY_COLUMNS);
  if (error?.code === "42703") {
    // A newer column (e.g. link_type, migration 0023) isn't there yet: read without it instead of showing nothing.
    ({ data, error } = await query(DIRECTORY_COLUMNS.replace(", link_type", "")));
  }
  if (error || !data?.length) {
    // Never keep an empty or failed answer for hours: it would hide the list after the migration
    // runs or the database recovers. The shortest cacheLife called wins.
    cacheLife("minutes");
    if (error && !missingTable(error.code)) console.error("[directories.read]", error.code, error.message);
    return [];
  }
  return (data as unknown as Directory[]).map((d) => ({ ...d, link_type: d.link_type ?? null }));
}

export async function getDirectory(slug: string): Promise<Directory | null> {
  return (await getDirectories()).find((d) => d.slug === slug) ?? null;
}
