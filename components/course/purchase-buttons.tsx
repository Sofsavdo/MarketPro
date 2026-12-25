"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { formatSom, cn } from "@/lib/utils";
import { validatePromoCode } from "@/lib/lms/promo-actions";
import type { Locale } from "@/i18n/routing";
import { CheckCircle2, XCircle } from "lucide-react";
import type { CourseTier } from "@/lib/academy/launch-settings";
import { OPERATOR_SUPPORT_PHONE } from "@/lib/constants";
import { formatCountdown, useFirstVisitOffer } from "@/components/offers/first-visit-offer";

type Tier = "start" | "standard" | "pro";

export function PurchaseButtons({
  courseId,
  returnTo,
  prices,
  locale,
  isLoggedIn,
  enabledTiers,
  tierBenefits,
}: {
  courseId: string;
  returnTo: string;
  prices: { start: number; standard: number; pro: number };
  locale: Locale;
  isLoggedIn: boolean;
  enabledTiers: CourseTier[];
  tierBenefits: Record<CourseTier, string>;
}) {
  const t = useTranslations("course");
  const tAuth = useTranslations("auth");
  const router = useRouter();
  const [tier, setTier] = useState<Tier>(enabledTiers[0] ?? "start");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [paymentRequestId, setPaymentRequestId] = useState<string | null>(null);
  const [promoCode, setPromoCode] = useState("");
  const [promoChecking, setPromoChecking] = useState(false);
  const [promoResult, setPromoResult] = useState<{
    code: string;
    tier: Tier;
    discountPercent: number;
    discountedAmount: number;
  } | null>(null);
  const [promoInvalid, setPromoInvalid] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const firstVisitOffer = useFirstVisitOffer();

  const price = prices[tier];
  // The applied preview only still matches if it was checked for this exact
  // tier and this exact code still sitting in the input — switching tiers
  // (which changes the price) or editing the code after activating must not
  // keep showing a discount computed against a different price.
  const appliedDiscount =
    promoResult && promoResult.code === promoCode.trim().toUpperCase() && promoResult.tier === tier
      ? promoResult
      : null;
  const welcomeOfferActive =
    tier === "start" &&
    !promoCode.trim() &&
    !appliedDiscount &&
    firstVisitOffer.status === "active" &&
    firstVisitOffer.courseId === courseId &&
    firstVisitOffer.regularPrice === price;
  const displayedPrice = appliedDiscount?.discountedAmount ?? (welcomeOfferActive ? firstVisitOffer.salePrice : price);

  const allTierOptions: { value: Tier; label: string; desc: string }[] = [
    { value: "start", label: t("tierStart"), desc: tierBenefits.start },
    { value: "standard", label: t("tierStandard"), desc: tierBenefits.standard },
    { value: "pro", label: t("tierPro"), desc: tierBenefits.pro },
  ];
  const tierOptions = allTierOptions.filter((option) => enabledTiers.includes(option.value));

  async function activatePromoCode() {
    const code = promoCode.trim();
    if (!code) return;
    setPromoChecking(true);
    setPromoInvalid(false);
    try {
      const result = await validatePromoCode(courseId, tier, code);
      if (result.valid && result.discountPercent !== undefined && result.discountedAmount !== undefined) {
        setPromoResult({
          code: code.toUpperCase(),
          tier,
          discountPercent: result.discountPercent,
          discountedAmount: result.discountedAmount,
        });
      } else {
        setPromoResult(null);
        setPromoInvalid(true);
      }
    } finally {
      setPromoChecking(false);
    }
  }

  async function pay() {
    if (!isLoggedIn) {
      router.push(`/login?next=${encodeURIComponent(returnTo)}`);
      return;
    }
    if (!termsAccepted) return;
    setLoading(true);
    setPayError(null);
    const requestId = paymentRequestId ?? crypto.randomUUID();
    setPaymentRequestId(requestId);
    try {
      const res = await fetch("/api/payments/tezcheck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          tier,
          promoCode: promoCode.trim() || undefined,
          termsAccepted: true,
          requestId,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      setPayError(t("paymentError"));
    } catch {
      setPayError(t("paymentError"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {tierOptions.length > 1 && <div>
        <p className="text-sm font-medium text-slate-300">{t("chooseTier")}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {tierOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                setTier(opt.value);
                setPaymentRequestId(null);
              }}
              className={cn(
                "rounded-lg border p-2.5 text-left text-xs transition-colors",
                tier === opt.value
                  ? "border-amber-500 bg-amber-500/10"
                  : "border-slate-700 hover:border-slate-600",
              )}
            >
              <p className={cn("font-semibold", tier === opt.value ? "text-amber-400" : "text-white")}>
                {opt.label}
              </p>
              <p className="mt-0.5 text-slate-400">{opt.desc}</p>
            </button>
          ))}
        </div>
      </div>}

      <div>
        {appliedDiscount ? (
          <div className="flex items-center gap-2">
            <p className="text-base font-medium text-slate-500 line-through">
              {formatSom(price, locale)}
            </p>
            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-400">
              -{appliedDiscount.discountPercent}%
            </span>
          </div>
        ) : welcomeOfferActive ? (
          <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-medium text-slate-500 line-through">{formatSom(price, locale)}</p>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
              −{Math.round(((price - firstVisitOffer.salePrice) / price) * 100)}%
            </span>
            <span className="text-xs font-semibold text-amber-800">2 soatlik taklif</span>
          </div>
        ) : null}
        <p className="text-2xl font-bold text-amber-500">{formatSom(displayedPrice, locale)}</p>
        {welcomeOfferActive && (
          <p className="mt-1 text-xs font-medium text-amber-700">
            Taklif tugashiga {formatCountdown(firstVisitOffer.remainingSeconds)}. Keyin {formatSom(price, locale)}.
          </p>
        )}
        {tierOptions.length === 1 && <p className="mt-1 text-sm leading-6 text-slate-400">{tierOptions[0].desc}</p>}
      </div>

      {!welcomeOfferActive && (
        <div>
          <label className="sr-only" htmlFor="course-promo-code">{t("promoCodePlaceholder")}</label>
          <div className="flex gap-2">
            <input
              id="course-promo-code"
              type="text"
              value={promoCode}
              onChange={(e) => {
                setPromoCode(e.target.value);
                setPaymentRequestId(null);
                setPromoInvalid(false);
              }}
              placeholder={t("promoCodePlaceholder")}
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm uppercase text-white placeholder:text-slate-500 placeholder:normal-case focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            />
            <Button
              type="button"
              variant="outline"
              disabled={!promoCode.trim() || promoChecking || !!appliedDiscount}
              onClick={activatePromoCode}
            >
              {promoChecking ? "..." : t("activatePromoCode")}
            </Button>
          </div>
          {appliedDiscount && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {t("promoCodeApplied")}
            </p>
          )}
          {promoInvalid && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-400">
              <XCircle className="h-3.5 w-3.5 shrink-0" /> {t("promoCodeInvalid")}
            </p>
          )}
        </div>
      )}

      <label className="flex items-start gap-2 text-xs text-slate-400">
        <input
          type="checkbox"
          checked={termsAccepted}
          onChange={(e) => setTermsAccepted(e.target.checked)}
          className="mt-0.5 accent-amber-500"
        />
        <span>
          {tAuth("termsAgreePrefix")}{" "}
          <Link href="/terms" target="_blank" className="text-amber-400 hover:underline">
            {tAuth("termsAgreeTerms")}
          </Link>{" "}
          {tAuth("termsAgreeAnd")}{" "}
          <Link href="/refund-policy" target="_blank" className="text-amber-400 hover:underline">
            {tAuth("termsAgreeRefund")}
          </Link>{" "}
          {tAuth("termsAgreeSuffix")}
        </span>
      </label>

      <div className="flex flex-col gap-2">
        <Button
          className="h-12 w-full justify-center rounded-xl gap-2"
          disabled={loading || !termsAccepted}
          onClick={pay}
        >
          {loading ? "..." : t("buyNow")}
        </Button>
        {payError && <p className="text-center text-sm text-red-400">{payError}</p>}
        <p className="text-center text-xs text-slate-500">{t("afterPaymentNote")}</p>
        <p className="text-center text-xs leading-5 text-slate-400">
          {t("supportPhoneNote")} <a className="font-semibold text-amber-400 hover:underline" href={`tel:${OPERATOR_SUPPORT_PHONE}`}>+998 33 445 36 36</a>
        </p>
      </div>
    </div>
  );
}
