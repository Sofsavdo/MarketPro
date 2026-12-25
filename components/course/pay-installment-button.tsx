"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { PaymentProviderPicker, type PaymentProvider } from "@/components/course/payment-provider-picker";

export function PayInstallmentButton({
  installmentPaymentId,
  tezcheckAvailable,
}: {
  installmentPaymentId: string;
  tezcheckAvailable: boolean;
}) {
  const t = useTranslations("course");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<PaymentProvider>(tezcheckAvailable ? "tezcheck" : "click");
  const [paymentRequestId, setPaymentRequestId] = useState<string | null>(null);

  async function pay() {
    setLoading(true);
    setError(null);
    const requestId = paymentRequestId ?? crypto.randomUUID();
    if (provider === "tezcheck") setPaymentRequestId(requestId);
    try {
      const res = await fetch(`/api/payments/${provider}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installmentPaymentId, requestId }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      setError(data?.error === "tezcheck_not_ready"
        ? "TezCheck hali tayyor emas. Admin panelda API ulanishi va webhook sozlamasini to‘liq bajaring."
        : t("paymentError"));
    } catch {
      setError(t("paymentError"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <PaymentProviderPicker
        value={provider}
        onChange={(nextProvider) => {
          setProvider(nextProvider);
          setPaymentRequestId(null);
        }}
        label={t("paymentMethod")}
        tezcheckAvailable={tezcheckAvailable}
      />
      <Button className="mt-2" size="sm" disabled={loading} onClick={pay}>
        {loading ? "..." : t("buyNow")}
      </Button>
      {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
    </div>
  );
}
