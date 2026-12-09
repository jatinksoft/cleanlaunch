import { z } from "zod";

export const MAX_LOGO_BYTES = 1024 * 1024; // keep in sync with the storage bucket limit
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

const optText = (max: number, msg?: string) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(max, msg ?? `Max ${max} characters`).nullable());
const optHttps = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z.url({ protocol: /^https$/, message: "Enter a valid https:// URL" }).max(300).nullable(),
);

export const PRICING_MODELS = [
  { value: "free", label: "Free" },
  { value: "freemium", label: "Freemium" },
  { value: "trial", label: "Free trial" },
  { value: "paid", label: "Paid" },
  { value: "open_source", label: "Open source" },
] as const;
export const PLATFORMS = ["Web", "iOS", "Android", "macOS", "Windows", "Linux", "Chrome extension", "API"] as const;

export const productSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(60),
  tagline: z.string().trim().min(5, "Tagline is too short").max(120, "Keep the tagline under 120 characters"),
  description: z.string().trim().max(5000).optional().default(""),
  website_url: z
    .url({ protocol: /^https$/, message: "Enter a valid https:// URL" })
    .trim()
    .max(300),
  category_id: z.coerce.number().int().positive("Choose a category"),
  problem: optText(600),
  audience: optText(300),
  features: z.array(z.string().trim().min(1).max(140, "Keep each feature under 140 characters")).max(6, "Up to 6 features"),
  pricing_model: z.preprocess((v) => (v === "" ? null : v), z.enum(["free", "freemium", "paid", "trial", "open_source"]).nullable()),
  pricing_note: optText(80),
  platforms: z.array(z.enum(PLATFORMS)).max(8),
  tags: z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9 -]{0,23}$/, "Tags: letters, numbers, spaces, max 24 chars")).max(5, "Up to 5 tags"),
  video_url: optHttps.refine((u) => !u || /^(https:\/\/)(www\.)?(youtube\.com|youtu\.be|loom\.com|vimeo\.com)\//.test(u), "Use a YouTube, Loom or Vimeo link"),
  x_url: optHttps,
  linkedin_url: optHttps,
  github_url: optHttps,
  maker_comment: optText(2000),
  preferred_launch_date: z.preprocess((v) => (v === "" ? null : v), z.iso.date().nullable()),
});

/** Read the wizard's FormData into (string echo values, parse result). */
export function readProductForm(fd: FormData) {
  const str = (k: string) => String(fd.get(k) ?? "");
  const features = fd.getAll("features").map(String).map((f) => f.trim()).filter(Boolean);
  const platforms = fd.getAll("platforms").map(String);
  const tags = str("tags").split(",").map((t) => t.trim()).filter(Boolean);
  const keys = ["name", "tagline", "description", "website_url", "category_id", "problem", "audience", "pricing_model", "pricing_note",
    "video_url", "x_url", "linkedin_url", "github_url", "maker_comment", "preferred_launch_date"] as const;
  const values: Record<string, string> = Object.fromEntries(keys.map((k) => [k, str(k)]));
  values.features = features.join("\n");
  values.platforms = platforms.join(",");
  values.tags = tags.join(", ");
  const parsed = productSchema.safeParse({ ...values, features, platforms, tags });
  return { values, parsed };
}

export const commentSchema = z.object({
  product_id: z.uuid(),
  body: z.string().trim().min(1, "Write something first").max(2000, "Comment is too long"),
});

/** Validate an uploaded logo by size + declared type + magic bytes (don't trust the extension). */
export async function validateLogo(file: File, maxBytes = MAX_LOGO_BYTES, label = "Logo"): Promise<string | null> {
  if (file.size === 0) return null; // optional
  if (file.size > maxBytes) return `${label} must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller`;
  if (!LOGO_TYPES.includes(file.type as (typeof LOGO_TYPES)[number])) return `${label} must be PNG, JPG or WebP`;

  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  const isJpg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  const isWebp = head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 && head[8] === 0x57 && head[9] === 0x45;
  if (!isPng && !isJpg && !isWebp) return "File content doesn't look like a valid image";
  return null;
}

export const reviewSchema = z.object({
  productId: z.uuid(),
  rating: z.coerce.number().int().min(1, "Pick a star rating").max(5),
  body: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(1000, "Keep it under 1000 characters").nullable()),
});
