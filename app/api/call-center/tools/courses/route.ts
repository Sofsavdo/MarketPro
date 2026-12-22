import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { computeMonthlyInstallment } from "@/lib/pricing";

/**
 * Agent tool "get_courses": the live catalog and prices, so the voice agent
 * never quotes a price an admin has since changed. Returns only what the
 * public course pages already show, so it needs no authentication.
 */
export async function POST() {
  const admin = await createAdminClient();
  const { data: courses } = await admin
    .from("courses")
    .select("slug, title_uz, title_ru, duration_months, price_start, price_standard, price_pro")
    .eq("is_published", true)
    .order("order_index", { ascending: true });

  return NextResponse.json({
    currency: "UZS",
    tiers: {
      start: "video darslar, materiallar, hamjamiyat, mentor guruhda javob beradi",
      standard: "Start + haftasiga 2 marta jonli dars",
      pro: "Start + haftasiga 3 marta jonli dars",
    },
    installment: "12 oylik muddatli to'lov bor, uni operator rasmiylashtiradi",
    courses: (courses ?? []).map((c) => ({
      slug: c.slug,
      title_uz: c.title_uz,
      title_ru: c.title_ru,
      duration_months: c.duration_months,
      price_start: c.price_start,
      price_standard: c.price_standard,
      price_pro: c.price_pro,
      installment_monthly_pro: computeMonthlyInstallment(c.price_pro),
    })),
  });
}

export const GET = POST;
