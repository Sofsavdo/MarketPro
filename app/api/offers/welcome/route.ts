import { NextRequest, NextResponse } from "next/server";
import { createClient, createPublicClient } from "@/lib/supabase/server";
import { getLessonAccess } from "@/lib/lms/access";
import {
  FIRST_VISIT_OFFER_DURATION_MS,
  FIRST_VISIT_OFFER_REGULAR_PRICE,
  FIRST_VISIT_OFFER_SALE_PRICE,
  FIRST_VISIT_OFFER_SLUG,
} from "@/lib/offers/first-visit-config";
import {
  createFirstVisitOfferToken,
  FIRST_VISIT_OFFER_COOKIE,
  readFirstVisitOfferToken,
} from "@/lib/offers/first-visit-cookie";

export const dynamic = "force-dynamic";

const COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

export async function POST(request: NextRequest) {
  // Course metadata is public under RLS. Use the anon client here instead of
  // opening a service-role connection for every visitor's first page view.
  const publicClient = await createPublicClient();
  const { data: course } = await publicClient
    .from("courses")
    .select("id, price_start, is_published")
    .eq("slug", FIRST_VISIT_OFFER_SLUG)
    .maybeSingle();

  if (!course?.is_published || course.price_start !== FIRST_VISIT_OFFER_REGULAR_PRICE) {
    return offerResponse({ status: "unavailable", courseId: course?.id ?? null, regularPrice: course?.price_start ?? FIRST_VISIT_OFFER_REGULAR_PRICE });
  }

  // Anonymous visitors do not need an auth round trip. Supabase auth cookies
  // are only created for signed-in sessions, so skip client setup for guests.
  const hasAuthCookie = request.cookies
    .getAll()
    .some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name));
  if (hasAuthCookie) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return createOfferForVisitor(request, course);

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.role === "admin") {
      return offerResponse({ status: "unavailable", courseId: course.id, regularPrice: course.price_start });
    }
    if ((await getLessonAccess(user.id, course.id)).hasCourseAccess) {
      return offerResponse({ status: "purchased", courseId: course.id, regularPrice: course.price_start });
    }
  }

  return createOfferForVisitor(request, course);
}

function createOfferForVisitor(
  request: NextRequest,
  course: { id: string; price_start: number; is_published: boolean },
) {
  const existing = readFirstVisitOfferToken(request.cookies.get(FIRST_VISIT_OFFER_COOKIE)?.value);
  if (existing?.courseId === course.id) {
    const remainingSeconds = Math.max(0, Math.ceil((existing.expiresAt - Date.now()) / 1000));
    return offerResponse({
      status: remainingSeconds > 0 ? "active" : "expired",
      courseId: course.id,
      regularPrice: course.price_start,
      expiresAt: existing.expiresAt,
      remainingSeconds,
    });
  }

  const token = createFirstVisitOfferToken(course.id);
  if (!token) return offerResponse({ status: "unavailable", courseId: course.id, regularPrice: course.price_start });

  const claims = readFirstVisitOfferToken(token);
  if (!claims) return offerResponse({ status: "unavailable", courseId: course.id, regularPrice: course.price_start });

  const response = offerResponse({
    status: "active",
    courseId: course.id,
    regularPrice: course.price_start,
    expiresAt: claims.expiresAt,
    remainingSeconds: Math.ceil(FIRST_VISIT_OFFER_DURATION_MS / 1000),
  });
  response.cookies.set(FIRST_VISIT_OFFER_COOKIE, token, {
    maxAge: COOKIE_MAX_AGE,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return response;
}

function offerResponse(input: {
  status: "active" | "expired" | "unavailable" | "purchased";
  courseId: string | null;
  regularPrice: number;
  expiresAt?: number;
  remainingSeconds?: number;
}) {
  return NextResponse.json({
    ...input,
    salePrice: FIRST_VISIT_OFFER_SALE_PRICE,
    serverNow: Date.now(),
  }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}
