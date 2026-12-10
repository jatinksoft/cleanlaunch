import { z } from "zod";
import { MIN_INTERESTS } from "@/lib/onboarding";

const RESERVED = new Set(["admin", "root", "support", "help", "cleanlaunch", "api", "settings", "dashboard", "login", "signup"]);

/** Empty string from a form field -> null. */
const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

const social = (re: RegExp, message: string) =>
  z.preprocess(emptyToNull, z.string().trim().max(200).regex(re, message).nullable());

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Name is too short").max(80),
  username: z.preprocess(
    emptyToNull,
    z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_]{3,30}$/, "3-30 characters: lowercase letters, numbers, underscores")
      .refine((u) => !RESERVED.has(u), "That username is reserved")
      .nullable(),
  ),
  bio: z.preprocess(emptyToNull, z.string().trim().max(280, "Keep your bio under 280 characters").nullable()),
  website: z.preprocess(
    emptyToNull,
    z.url({ protocol: /^https$/, message: "Enter a valid https:// URL" }).max(300).nullable(),
  ),
  headline: z.preprocess(emptyToNull, z.string().trim().max(80, "Keep it under 80 characters").nullable()),
  location: z.preprocess(emptyToNull, z.string().trim().max(60).nullable()),
  x_url: social(/^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/?$/, "Use https://x.com/yourname"),
  linkedin_url: social(/^https:\/\/([a-z]+\.)?linkedin\.com\/(in|company)\/[^/?#\s]+\/?$/, "Use https://linkedin.com/in/yourname"),
  github_url: social(/^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/?$/, "Use https://github.com/yourname"),
});

export type ProfileInput = z.infer<typeof profileSchema>;

export const onboardingSchema = z.object({
  full_name: profileSchema.shape.full_name,
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/, "3-30 characters: lowercase letters, numbers, underscores")
    .refine((u) => !RESERVED.has(u), "That username is reserved"),
  persona: z.enum(["maker", "explorer", "both"], { message: "Pick what brings you here" }),
  interests: z.array(z.string().regex(/^[a-z0-9-]{1,40}$/)).min(MIN_INTERESTS, `Pick at least ${MIN_INTERESTS} topics`).max(12),
  bio: profileSchema.shape.bio,
});
