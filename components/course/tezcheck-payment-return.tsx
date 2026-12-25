"use client";

import { useEffect, useState } from "react";

type PaymentState = "checking" | "paid" | "pending" | "error";

export function TezCheckPaymentReturn() {
  const [state, setState] = useState<PaymentState>("checking");

  useEffect(() => {
    let cancelled = false;
    async function checkPayment() {
      for (let attempt = 0; attempt < 6 && !cancelled; attempt += 1) {
        try {
          const response = await fetch("/api/payments/tezcheck/status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
            cache: "no-store",
          });
          const data = await response.json().catch(() => null) as { status?: string } | null;
          if (cancelled) return;
          if (response.ok && data?.status === "paid") {
            setState("paid");
            return;
          }
          if (!response.ok && response.status !== 404) {
            setState("error");
            return;
          }
          setState("pending");
        } catch {
          if (!cancelled) setState("error");
          return;
        }
        if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
    void checkPayment();
    return () => { cancelled = true; };
  }, []);

  const message = {
    checking: "TezCheck to‘lovi tekshirilmoqda…",
    paid: "To‘lov tasdiqlandi. Kursga kirish faollashtirildi.",
    pending: "To‘lov hali tasdiqlanmadi. Bank tasdig‘i biroz kechikishi mumkin; sahifani yangilab ko‘ring.",
    error: "To‘lov holatini hozir tekshirib bo‘lmadi. To‘lovlar bo‘limidan qayta tekshiring yoki admin bilan bog‘laning.",
  }[state];

  return (
    <div
      role="status"
      className={`mb-5 rounded-xl border p-4 text-sm ${state === "paid" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200" : "border-slate-700 bg-slate-900/50 text-slate-300"}`}
    >
      {message}
    </div>
  );
}
