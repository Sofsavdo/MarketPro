"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { isSafeTelegramUrl, type CourseTier } from "@/lib/academy/launch-settings";

export async function saveAcademyLaunchSettings(formData: FormData) {
  await requireAdmin();

  const enabledCourseTiers: CourseTier[] = ["start"];
  if (formData.get("standard_enabled") === "on") enabledCourseTiers.push("standard");
  if (formData.get("pro_enabled") === "on") enabledCourseTiers.push("pro");
  const installmentEnabledTiers: CourseTier[] = [];
  if (formData.get("installment_standard_enabled") === "on") installmentEnabledTiers.push("standard");
  if (formData.get("installment_pro_enabled") === "on") installmentEnabledTiers.push("pro");

  const supportTelegramUrl = String(formData.get("support_telegram_url") ?? "").trim();
  if (!isSafeTelegramUrl(supportTelegramUrl)) {
    redirect("/admin/launch-settings?error=telegram");
  }

  const tierBenefits = {
    start: String(formData.get("benefit_start") ?? "").trim(),
    standard: String(formData.get("benefit_standard") ?? "").trim(),
    pro: String(formData.get("benefit_pro") ?? "").trim(),
  };
  if (Object.values(tierBenefits).some((value) => !value || value.length > 500)) {
    redirect("/admin/launch-settings?error=benefit");
  }

  const admin = await createAdminClient();
  const { error } = await admin.from("academy_launch_settings").upsert({
    singleton: true,
    enabled_course_tiers: enabledCourseTiers,
    subscriptions_enabled: formData.get("subscriptions_enabled") === "on",
    live_sessions_enabled: formData.get("live_sessions_enabled") === "on",
    installment_enabled_tiers: installmentEnabledTiers,
    support_telegram_url: supportTelegramUrl,
    tier_benefits: tierBenefits,
    updated_at: new Date().toISOString(),
  }, { onConflict: "singleton" });

  if (error) redirect("/admin/launch-settings?error=save");

  revalidatePath("/", "layout");
  updateTag("academy-launch-settings");
  for (const path of [
    "/[locale]",
    "/[locale]/courses",
    "/[locale]/courses/[slug]",
    "/[locale]/pricing",
    "/[locale]/live",
    "/[locale]/live/[sessionId]",
    "/[locale]/dashboard",
  ]) revalidatePath(path, "page");

  redirect("/admin/launch-settings?saved=1");
}
