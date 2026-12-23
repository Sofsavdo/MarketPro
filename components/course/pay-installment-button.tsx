"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { PaymentProviderPicker, type PaymentProvider } from "@/components/course/payment-provider-picker";

export function PayInstallmentButton({ installmentPaymentId }: { installmentPaymentId: string }) {
  const t = useTranslations("course");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [provider, setProvider] = useState<PaymentProvider>("click");

  async function pay() {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(`/api/payments/${provider}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installmentPaymentId }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      setError(true);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <PaymentProviderPicker value={provider} onChange={setProvider} label={t("paymentMethod")} />
      <Button className="mt-2" size="sm" disabled={loading} onClick={pay}>
        {loading ? "..." : t("buyNow")}
      </Button>
      {error && <p className="mt-1.5 text-xs text-red-500">{t("paymentError")}</p>}
    </div>
  );
}
