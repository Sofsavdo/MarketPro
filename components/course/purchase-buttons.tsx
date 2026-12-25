"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { formatSom, cn } from "@/lib/utils";
import { validatePromoCode } from "@/lib/lms/promo-actions";
import type { Locale } from "@/i18n/routing";
import { BadgePercent, CheckCircle2, Clock3, Flame, XCircle } from "lucide-react";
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

      <div className={cn(
        "min-w-0 rounded-2xl border p-4 sm:p-5",
        welcomeOfferActive
          ? "border-amber-300 bg-gradient-to-br from-amber-50 via-orange-50 to-rose-50 shadow-md shadow-amber-900/10"
          : "border-slate-200 bg-slate-50",
      )}>
        {welcomeOfferActive ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-amber-100 px-3 text-xs font-extrabold uppercase tracking-wide text-amber-950">
                <Flame className="h-4 w-4 text-orange-600" aria-hidden="true" /> 2 soatlik taklif
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-3 py-1.5 text-sm font-extrabold text-white shadow-sm">
                <BadgePercent className="h-4 w-4" aria-hidden="true" />
                −{Math.round(((price - firstVisitOffer.salePrice) / price) * 100)}% chegirma
              </span>
            </div>
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Taklif narxi</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="text-4xl font-black leading-none tracking-[-0.05em] text-amber-800 sm:text-5xl">
                {formatSom(displayedPrice, locale)}
              </p>
              <p className="text-base font-semibold text-slate-500 line-through decoration-rose-500 decoration-2 sm:text-lg">
                {formatSom(price, locale)}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-white/80 px-3 py-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800">
                <Clock3 className="h-4 w-4 text-rose-600" aria-hidden="true" /> Tugashiga qoldi
              </span>
              <span className="rounded-lg bg-slate-950 px-3 py-1.5 font-mono text-2xl font-bold tabular-nums tracking-[0.04em] text-amber-200 sm:text-3xl">
                {formatCountdown(firstVisitOffer.remainingSeconds)}
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-600 sm:text-sm">
              Timer tugagach narx <span className="font-bold text-slate-900">{formatSom(price, locale)}</span> bo‘ladi.
            </p>
          </>
        ) : (
          <>
            {appliedDiscount && (
              <div className="mb-1 flex items-center gap-2">
                <p className="text-base font-medium text-slate-500 line-through">{formatSom(price, locale)}</p>
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                  −{appliedDiscount.discountPercent}%
                </span>
              </div>
            )}
            <p className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">{formatSom(displayedPrice, locale)}</p>
            {tierOptions.length === 1 && <p className="mt-1 text-sm leading-6 text-slate-600">{tierOptions[0].desc}</p>}
          </>
        )}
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
