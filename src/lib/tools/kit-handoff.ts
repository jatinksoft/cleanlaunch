/** Carries the AI SEO kit's result to the submit form, in this browser only. The maker still reviews every field. */

export const KIT_HANDOFF_KEY = "cl:kit-handoff:v1";

/** Same names and limits as the submit form's fields. */
const LIMITS = { website_url: 300, name: 60, tagline: 120, description: 5000, audience: 300, x_url: 300, linkedin_url: 300, github_url: 300 } as const;
type TextField = keyof typeof LIMITS;
export type KitHandoff = Partial<Record<TextField, string>> & { features?: string[] };

/** False when the browser blocks storage (private mode, full disk): the form then simply starts empty. */
export function saveKitHandoff(h: KitHandoff): boolean {
  try {
    localStorage.setItem(KIT_HANDOFF_KEY, JSON.stringify(h));
    return true;
  } catch {
    return false;
  }
}

export function parseKitHandoff(raw: string | null): KitHandoff | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Record<string, unknown> | null;
    if (typeof d !== "object" || d === null) return null;
    const out: KitHandoff = {};
    for (const key of Object.keys(LIMITS) as TextField[]) {
      const v = d[key];
      if (typeof v === "string" && v.trim()) out[key] = v.trim().slice(0, LIMITS[key]);
    }
    if (Array.isArray(d.features)) out.features = d.features.filter((f): f is string => typeof f === "string" && !!f.trim()).map((f) => f.trim().slice(0, 140)).slice(0, 6);
    return out.website_url?.startsWith("https://") ? out : null;
  } catch {
    return null;
  }
}
