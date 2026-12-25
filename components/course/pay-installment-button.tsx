"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function PayInstallmentButton({
  installmentPaymentId,
}: {
  installmentPaymentId: string;
}) {
  const t = useTranslations("course");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentRequestId, setPaymentRequestId] = useState<string | null>(null);

  async function pay() {
    setLoading(true);
    setError(null);
    const requestId = paymentRequestId ?? crypto.randomUUID();
    setPaymentRequestId(requestId);
    try {
      const res = await fetch("/api/payments/tezcheck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installmentPaymentId, requestId }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      setError(t("paymentError"));
    } catch {
      setError(t("paymentError"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <Button className="mt-2" size="sm" disabled={loading} onClick={pay}>
        {loading ? "..." : t("buyNow")}
      </Button>
      {error && <p className="mt-1.5 text-xs text-red-500">{error}</p>}
    </div>
  );
}
