"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { PaymentProviderPicker, type PaymentProvider } from "@/components/course/payment-provider-picker";

export function SubscribeButtons({
  plan,
  returnTo = "/pricing",
  isLoggedIn,
  tezcheckAvailable,
}: {
  plan: "monthly" | "yearly";
  returnTo?: string;
  isLoggedIn: boolean;
  tezcheckAvailable: boolean;
}) {
  const t = useTranslations("course");
  const tAuth = useTranslations("auth");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [provider, setProvider] = useState<PaymentProvider>(tezcheckAvailable ? "tezcheck" : "click");
  const [paymentRequestId, setPaymentRequestId] = useState<string | null>(null);
  const [promoCode, setPromoCode] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  async function pay() {
    if (!isLoggedIn) {
      router.push(`/login?next=${encodeURIComponent(returnTo)}`);
      return;
    }
    if (!termsAccepted) return;
    setLoading(true);
    setPayError(null);
    const requestId = paymentRequestId ?? crypto.randomUUID();
    if (provider === "tezcheck") setPaymentRequestId(requestId);
    try {
      const res = await fetch(`/api/payments/${provider}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscriptionPlan: plan,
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
      setPayError(data?.error === "tezcheck_not_ready"
        ? "TezCheck hali tayyor emas. Admin panelda API ulanishi va webhook sozlamasini to‘liq bajaring."
        : t("paymentError"));
    } catch {
      setPayError(t("paymentError"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="subscription-promo-code" className="text-xs font-medium text-slate-400">{t("promoCodePlaceholder")}</label>
      <input
        id="subscription-promo-code"
        type="text"
        value={promoCode}
        onChange={(e) => {
          setPromoCode(e.target.value);
          setPaymentRequestId(null);
        }}
        placeholder={t("promoCodePlaceholder")}
        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm uppercase text-white placeholder:text-slate-500 placeholder:normal-case focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      />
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
      <PaymentProviderPicker
        value={provider}
        onChange={(nextProvider) => {
          setProvider(nextProvider);
          setPaymentRequestId(null);
        }}
        label={t("paymentMethod")}
        tezcheckAvailable={tezcheckAvailable}
      />
      <Button
        className="h-12 w-full justify-center rounded-xl gap-2"
        disabled={loading || !termsAccepted}
        onClick={pay}
      >
        {loading ? "..." : t("buyNow")}
      </Button>
      {payError && <p className="text-center text-sm text-red-400">{payError}</p>}
      <p className="text-center text-xs text-slate-500">{t("afterPaymentNote")}</p>
    </div>
  );
}
