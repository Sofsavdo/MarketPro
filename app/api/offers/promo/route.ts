import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";
import { resolvePromoCode } from "@/lib/payments/resolve-amount";
import {
  createPromoOfferToken,
  PROMO_OFFER_COOKIE,
  PROMO_OFFER_DURATION_MS,
  readPromoOfferToken,
  type PromoOfferClaims,
} from "@/lib/offers/promo-timer";

type Tier = PromoOfferClaims["tier"];

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

async function getOffer(courseId: string, tier: Tier, code: string, expiresAt: number) {
  const admin = await createAdminClient();
  const [courseResult, promo, settings] = await Promise.all([
    admin.from("courses")
      .select("price_start, price_standard, price_pro, is_published")
      .eq("id", courseId)
      .maybeSingle(),
    resolvePromoCode(admin, code),
    getAcademyLaunchSettings(),
  ]);
  const course = courseResult.data;
  if (!course?.is_published || !promo || !settings.enabledCourseTiers.includes(tier)) return null;
  const prices = { start: course.price_start, standard: course.price_standard, pro: course.price_pro };
  const price = prices[tier];
  if (!Number.isFinite(price) || price <= 0) return null;
  const discountAmount = Math.round((price * promo.discount_percent) / 100);
  return {
    code: promo.code,
    discountPercent: promo.discount_percent,
    discountedAmount: price - discountAmount,
    expiresAt,
    serverNow: Date.now(),
  };
}

function parseTarget(courseId: string | null, tier: string | null): { courseId: string; tier: Tier } | null {
  if (!courseId || !tier || !["start", "standard", "pro"].includes(tier)) return null;
  return { courseId, tier: tier as Tier };
}

export async function GET(request: NextRequest) {
  const target = parseTarget(request.nextUrl.searchParams.get("courseId"), request.nextUrl.searchParams.get("tier"));
  if (!target) return jsonError("invalid_request", 400);
  const claims = readPromoOfferToken(request.cookies.get(PROMO_OFFER_COOKIE)?.value);
  if (!claims || claims.courseId !== target.courseId || claims.tier !== target.tier) {
    return NextResponse.json({ active: false, serverNow: Date.now() });
  }
  if (claims.expiresAt <= Date.now()) {
    return NextResponse.json({ active: false, expired: true, code: claims.code, serverNow: Date.now() });
  }
  const offer = await getOffer(claims.courseId, claims.tier, claims.code, claims.expiresAt);
  if (!offer) return NextResponse.json({ active: false, serverNow: Date.now() });
  return NextResponse.json({ active: true, ...offer });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { courseId?: unknown; tier?: unknown; code?: unknown } | null;
  const target = parseTarget(
    typeof body?.courseId === "string" ? body.courseId : null,
    typeof body?.tier === "string" ? body.tier : null,
  );
  const code = typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!target || !code || code.length > 80) return jsonError("invalid_request", 400);

  const existing = readPromoOfferToken(request.cookies.get(PROMO_OFFER_COOKIE)?.value);
  if (existing && existing.courseId === target.courseId && existing.tier === target.tier && existing.code === code) {
    if (existing.expiresAt <= Date.now()) return jsonError("promo_offer_expired", 410);
    const current = await getOffer(existing.courseId, existing.tier, existing.code, existing.expiresAt);
    return current ? NextResponse.json({ active: true, ...current }) : jsonError("promo_code_invalid", 400);
  }

  const expiresAt = Date.now() + PROMO_OFFER_DURATION_MS;
  const offer = await getOffer(target.courseId, target.tier, code, expiresAt);
  if (!offer) return jsonError("promo_code_invalid", 400);
  const token = createPromoOfferToken({ ...target, code, startedAt: expiresAt - PROMO_OFFER_DURATION_MS, expiresAt });
  if (!token) return jsonError("promo_unavailable", 503);

  const response = NextResponse.json({ active: true, ...offer });
  response.cookies.set(PROMO_OFFER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 24 * 60 * 60,
  });
  return response;
}
