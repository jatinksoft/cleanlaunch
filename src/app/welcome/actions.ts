"use server";

import { z } from "zod";
import { notifyUser } from "@/lib/notify";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { takeReturnTo } from "@/lib/return-to";
import { createClient } from "@/lib/supabase/server";
import { onboardingSchema } from "@/lib/validation/profile";
import type { ActionState } from "@/app/products/actions";

/** `redirectTo` = done: the form does a full page load there (a soft navigation after this action could stall). */
export type OnboardingState = ActionState & { redirectTo?: string };

export async function completeOnboarding(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const user = await getUser();
  if (!user) redirect("/login?next=/welcome");

  const values = {
    full_name: String(formData.get("full_name") ?? ""),
    username: String(formData.get("username") ?? ""),
    persona: String(formData.get("persona") ?? ""),
    bio: String(formData.get("bio") ?? ""),
    interests: formData.getAll("interests").map(String).join(","),
  };
  const parsed = onboardingSchema.safeParse({ ...values, interests: values.interests ? values.interests.split(",") : [] });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ ...parsed.data, onboarded_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) {
    if (error.code === "23505") return { fieldErrors: { username: ["That username is taken"] }, values };
    if (error.code === "23514") return { fieldErrors: { username: ["That username isn't allowed"] }, values };
    console.error("[onboarding]", error.code, error.message);
    return { error: "Could not save. Please try again.", values };
  }

  const maker = parsed.data.persona !== "explorer";
  await notifyUser(user.id, null, {
    template: maker ? "welcome-maker" : "welcome-explorer",
    vars: {
      NAME: parsed.data.full_name.split(" ")[0],
      PROFILE_URL: `/u/${parsed.data.username}`,
      SUBMIT_URL: "/submit",
      BOARD_URL: "/week",
    },
    key: `welcome-${user.id}`,
  });

  revalidatePath("/", "layout");
  const back = await takeReturnTo();
  return { redirectTo: back || (parsed.data.persona === "explorer" ? "/?welcome=1" : "/dashboard?welcome=1") };
}
