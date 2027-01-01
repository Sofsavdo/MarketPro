"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { formatSom, cn } from "@/lib/utils";
import type { Locale } from "@/i18n/routing";
import { BadgePercent, CheckCircle2, Clock3, XCircle } from "lucide-react";
import type { CourseTier } from "@/lib/academy/launch-settings";
import { OPERATOR_SUPPORT_PHONE } from "@/lib/constants";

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
    expiresAt: number;
  } | null>(null);
  const [promoInvalid, setPromoInvalid] = useState(false);
  const [promoExpired, setPromoExpired] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/offers/promo?courseId=${encodeURIComponent(courseId)}&tier=${tier}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.active && typeof data.code === "string") {
          setPromoCode(data.code);
          setPromoResult({
            code: data.code,
            tier,
            discountPercent: data.discountPercent,
            discountedAmount: data.discountedAmount,
            expiresAt: Date.now() + Math.max(0, data.expiresAt - data.serverNow),
          });
          setPromoExpired(false);
        } else if (data?.expired) {
          setPromoCode(data.code ?? "");
          setPromoResult(null);
          setPromoExpired(true);
        }
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [courseId, tier]);

  const price = prices[tier];
  // The applied preview only still matches if it was checked for this exact
  // tier and this exact code still sitting in the input — switching tiers
  // (which changes the price) or editing the code after activating must not
  // keep showing a discount computed against a different price.
  const appliedDiscount =
    promoResult && promoResult.expiresAt > now && promoResult.code === promoCode.trim().toUpperCase() && promoResult.tier === tier
      ? promoResult
      : null;
  const displayedPrice = appliedDiscount?.discountedAmount ?? price;
  const showPromoExpired = promoExpired || Boolean(promoResult && promoResult.expiresAt <= now);
  const promoRemainingSeconds = appliedDiscount
    ? Math.max(0, Math.ceil((appliedDiscount.expiresAt - now) / 1000))
    : 0;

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
    setPaymentRequestId(null);
    setPromoInvalid(false);
    setPromoExpired(false);
    try {
      const response = await fetch("/api/offers/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, tier, code }),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.active && result.discountPercent !== undefined && result.discountedAmount !== undefined) {
        setPromoResult({
          code: result.code,
          tier,
          discountPercent: result.discountPercent,
          discountedAmount: result.discountedAmount,
          expiresAt: Date.now() + Math.max(0, result.expiresAt - result.serverNow),
        });
        setPromoExpired(false);
      } else {
        setPromoResult(null);
        setPromoExpired(result?.error === "promo_offer_expired");
        setPromoInvalid(result?.error !== "promo_offer_expired");
      }
    } catch {
      setPromoResult(null);
      setPromoInvalid(true);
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
    const requestId = promoResult && promoResult.expiresAt <= Date.now()
      ? crypto.randomUUID()
      : paymentRequestId ?? crypto.randomUUID();
    setPaymentRequestId(requestId);
    try {
      const res = await fetch("/api/payments/tezcheck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          tier,
          promoCode: appliedDiscount ? appliedDiscount.code : undefined,
          termsAccepted: true,
          requestId,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      setPayError(data?.error === "promo_offer_expired"
        ? "Promo-kod muddati tugadi. Kurs narxi 699 000 so‘m bo‘lib qoldi."
        : data?.error === "promo_code_invalid"
          ? "Promo-kod endi amal qilmaydi. Boshqa kod kiriting yoki oddiy narxda davom eting."
        : t("paymentError"));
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

      <div className={cn("min-w-0 rounded-2xl border p-4 sm:p-5", appliedDiscount ? "border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50" : "border-slate-200 bg-slate-50")}>
        {appliedDiscount && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
              <BadgePercent className="h-3.5 w-3.5" aria-hidden="true" /> Promo-kod: −{appliedDiscount.discountPercent}%
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
              <Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> {Math.floor(promoRemainingSeconds / 60).toString().padStart(2, "0")}:{(promoRemainingSeconds % 60).toString().padStart(2, "0")} qoldi
            </span>
          </div>
        )}
        {appliedDiscount && <p className="mb-1 text-base font-medium text-slate-500 line-through">{formatSom(price, locale)}</p>}
        <p className={cn("text-3xl font-extrabold tracking-tight sm:text-4xl", appliedDiscount ? "text-amber-900" : "text-slate-950")}>{formatSom(displayedPrice, locale)}</p>
        {tierOptions.length === 1 && <p className="mt-1 text-sm leading-6 text-slate-600">{tierOptions[0].desc}</p>}
        {appliedDiscount && <p className="mt-2 text-xs text-slate-600">Promo narxi 59 daqiqa davomida amal qiladi. Vaqt tugagach kurs narxi {formatSom(price, locale)} bo‘ladi.</p>}
      </div>

        <div>
          <label className="sr-only" htmlFor="course-promo-code">{t("promoCodePlaceholder")}</label>
          <div className="flex gap-2">
            <input
              id="course-promo-code"
              type="text"
              value={promoCode}
              onChange={(e) => {
                setPromoCode(e.target.value);
                setPromoResult(null);
                setPaymentRequestId(null);
                setPromoInvalid(false);
                setPromoExpired(false);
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
          {showPromoExpired && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-700">
              <Clock3 className="h-3.5 w-3.5 shrink-0" /> Promo-kod muddati tugadi. Kurs narxi {formatSom(price, locale)}.
            </p>
          )}
        </div>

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
