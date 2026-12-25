import { createAdminClient } from "@/lib/supabase/server";
import { unstable_cache } from "next/cache";

export type CourseTier = "start" | "standard" | "pro";

export interface AcademyLaunchSettings {
  enabledCourseTiers: CourseTier[];
  subscriptionsEnabled: boolean;
  liveSessionsEnabled: boolean;
  installmentEnabledTiers: CourseTier[];
  supportTelegramUrl: string;
  tierBenefits: Record<CourseTier, string>;
}

export const DEFAULT_LAUNCH_SETTINGS: AcademyLaunchSettings = {
  enabledCourseTiers: ["start"],
  subscriptionsEnabled: false,
  liveSessionsEnabled: false,
  installmentEnabledTiers: [],
  supportTelegramUrl: "https://t.me/izdosh_operator",
  tierBenefits: {
    start: "Barcha mavjud video darslar va materiallar, Telegram orqali admin yordami.",
    standard: "Start imkoniyatlari va reja asosidagi jonli darslar.",
    pro: "Standart imkoniyatlari va individual mentor yordami.",
  },
};

const TIERS: CourseTier[] = ["start", "standard", "pro"];

async function fetchAcademyLaunchSettings(): Promise<AcademyLaunchSettings> {
  try {
    const admin = await createAdminClient();
    const { data } = await admin
      .from("academy_launch_settings")
      .select("enabled_course_tiers, subscriptions_enabled, live_sessions_enabled, installment_enabled_tiers, support_telegram_url, tier_benefits")
      .eq("singleton", true)
      .maybeSingle();

    if (!data) return DEFAULT_LAUNCH_SETTINGS;
    const tiers = Array.isArray(data.enabled_course_tiers)
      ? data.enabled_course_tiers.filter((tier): tier is CourseTier => TIERS.includes(tier as CourseTier))
      : DEFAULT_LAUNCH_SETTINGS.enabledCourseTiers;
    const benefits = data.tier_benefits && typeof data.tier_benefits === "object"
      ? data.tier_benefits as Record<string, unknown>
      : {};

    return {
      enabledCourseTiers: tiers.includes("start") ? tiers : ["start", ...tiers],
      subscriptionsEnabled: data.subscriptions_enabled === true,
      liveSessionsEnabled: data.live_sessions_enabled === true,
      installmentEnabledTiers: Array.isArray(data.installment_enabled_tiers)
        ? data.installment_enabled_tiers.filter((tier): tier is CourseTier =>
            (tier === "standard" || tier === "pro") && TIERS.includes(tier as CourseTier),
          )
        : [],
      supportTelegramUrl: isSafeTelegramUrl(data.support_telegram_url)
        ? data.support_telegram_url
        : DEFAULT_LAUNCH_SETTINGS.supportTelegramUrl,
      tierBenefits: {
        start: getBenefit(benefits.start, DEFAULT_LAUNCH_SETTINGS.tierBenefits.start),
        standard: getBenefit(benefits.standard, DEFAULT_LAUNCH_SETTINGS.tierBenefits.standard),
        pro: getBenefit(benefits.pro, DEFAULT_LAUNCH_SETTINGS.tierBenefits.pro),
      },
    };
  } catch {
    return DEFAULT_LAUNCH_SETTINGS;
  }
}

export const getAcademyLaunchSettings = unstable_cache(
  fetchAcademyLaunchSettings,
  ["academy-launch-settings"],
  { revalidate: 300, tags: ["academy-launch-settings"] },
);

function getBenefit(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

export function isSafeTelegramUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ["t.me", "telegram.me"].includes(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}
