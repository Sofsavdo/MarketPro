import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { createTezCheckBill, isTezCheckReady } from "@/lib/payments/tezcheck";
import { resolvePurchase } from "@/lib/payments/resolve-amount";
import { SOFSAVDO_REF_COOKIE } from "@/lib/constants";
import { getLessonAccess } from "@/lib/lms/access";
import { FIRST_VISIT_OFFER_REGULAR_PRICE, FIRST_VISIT_OFFER_SALE_PRICE } from "@/lib/offers/first-visit-config";
import { FIRST_VISIT_OFFER_COOKIE, readFirstVisitOfferToken } from "@/lib/offers/first-visit-cookie";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    courseId?: unknown;
    tier?: unknown;
    subscriptionPlan?: unknown;
    installmentPaymentId?: unknown;
    promoCode?: unknown;
    termsAccepted?: unknown;
    requestId?: unknown;
  } | null;
  if (!body || (body.requestId !== undefined && (typeof body.requestId !== "string" || !UUID_PATTERN.test(body.requestId)))) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const courseId = typeof body.courseId === "string" ? body.courseId : undefined;
  const tier = body.tier === "start" || body.tier === "standard" || body.tier === "pro" ? body.tier : undefined;
  const subscriptionPlan = body.subscriptionPlan === "monthly" || body.subscriptionPlan === "yearly"
    ? body.subscriptionPlan
    : undefined;
  const installmentPaymentId = typeof body.installmentPaymentId === "string" ? body.installmentPaymentId : undefined;
  const promoCode = typeof body.promoCode === "string" ? body.promoCode : undefined;
  const termsAccepted = body.termsAccepted === true;

  if ((courseId || subscriptionPlan) && !termsAccepted) {
    return NextResponse.json({ error: "terms_not_accepted" }, { status: 400 });
  }
  if (!isTezCheckReady()) {
    return NextResponse.json({ error: "tezcheck_not_ready" }, { status: 503 });
  }

  let resolved = await resolvePurchase({ userId: user.id, courseId, tier, subscriptionPlan, installmentPaymentId, promoCode });
  if (!resolved) return NextResponse.json({ error: "invalid_purchase" }, { status: 400 });

  if (courseId && tier === "start" && !promoCode) {
    const offer = readFirstVisitOfferToken(request.cookies.get(FIRST_VISIT_OFFER_COOKIE)?.value);
    if (offer?.courseId === courseId && offer.expiresAt > Date.now()) {
      const access = await getLessonAccess(user.id, courseId);
      if (!access.hasCourseAccess && resolved.amount === FIRST_VISIT_OFFER_REGULAR_PRICE) {
        resolved = {
          ...resolved,
          amount: FIRST_VISIT_OFFER_SALE_PRICE,
          discountAmount: FIRST_VISIT_OFFER_REGULAR_PRICE - FIRST_VISIT_OFFER_SALE_PRICE,
        };
      }
    }
  }

  const admin = await createAdminClient();
  const paymentId = typeof body.requestId === "string" ? body.requestId : randomUUID();
  const { data: existing } = await admin
    .from("payments")
    .select("id, user_id, provider, status, amount, course_id, tier, subscription_plan, installment_payment_id, promo_code, provider_transaction_id, provider_checkout_url")
    .eq("id", paymentId)
    .maybeSingle();

  if (existing && (
    existing.user_id !== user.id ||
    existing.provider !== "tezcheck" ||
    existing.status !== "pending" ||
    existing.course_id !== (courseId ?? null) ||
    existing.tier !== resolved.tier ||
    existing.subscription_plan !== (subscriptionPlan ?? null) ||
    existing.installment_payment_id !== resolved.installmentPaymentId ||
    existing.promo_code !== resolved.promoCode
  )) {
    return NextResponse.json({ error: "payment_request_conflict" }, { status: 409 });
  }
  if (existing?.provider_checkout_url) {
    return NextResponse.json({ checkoutUrl: existing.provider_checkout_url });
  }
  if (existing && existing.amount !== resolved.amount) {
    return NextResponse.json({ error: "payment_request_conflict" }, { status: 409 });
  }

  if (!existing) {
    const referralClickToken = courseId ? (request.cookies.get(SOFSAVDO_REF_COOKIE)?.value ?? null) : null;
    const { error } = await admin.from("payments").insert({
      id: paymentId,
      user_id: user.id,
      provider: "tezcheck",
      amount: resolved.amount,
      discount_amount: resolved.discountAmount,
      status: "pending",
      course_id: courseId ?? null,
      tier: resolved.tier,
      subscription_plan: subscriptionPlan ?? null,
      installment_payment_id: resolved.installmentPaymentId,
      promo_code: resolved.promoCode,
      referral_click_token: referralClickToken,
      terms_accepted_at: termsAccepted ? new Date().toISOString() : null,
    });
    if (error) return NextResponse.json({ error: "could_not_create_payment" }, { status: 500 });
  }

  try {
    const { billId, paymentUrl } = await createTezCheckBill({
      paymentId,
      amountSom: resolved.amount,
      title: "Izdosh Academy — kurs to‘lovi",
    });
    const { error } = await admin
      .from("payments")
      .update({ provider_transaction_id: billId, provider_checkout_url: paymentUrl })
      .eq("id", paymentId)
      .eq("status", "pending");
    if (error) throw new Error("payment_link_save_failed");
    return NextResponse.json({ checkoutUrl: paymentUrl });
  } catch (error) {
    const code = error instanceof Error ? error.message : "tezcheck_request_failed";
    console.error("[tezcheck/create-bill]", code);
    if (code === "tezcheck_not_configured") {
      return NextResponse.json({ error: code }, { status: 503 });
    }
    return NextResponse.json({ error: "tezcheck_request_failed" }, { status: 502 });
  }
}
