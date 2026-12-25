"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function TezCheckConnectionCheck() {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<"ready" | "missing" | "failed" | null>(null);

  async function check() {
    setChecking(true);
    setResult(null);
    try {
      const response = await fetch("/api/admin/payments/tezcheck/status", { cache: "no-store" });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.ok) setResult("ready");
      else setResult(data?.error === "tezcheck_not_configured" ? "missing" : "failed");
    } catch {
      setResult("failed");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <Button type="button" size="sm" variant="outline" disabled={checking} onClick={check}>
        {checking ? "Tekshirilmoqda…" : "TezCheck ulanishini sinash"}
      </Button>
      {result === "ready" && <span role="status" className="text-sm text-emerald-300">API tokeni va kassa kodi ishlayapti.</span>}
      {result === "missing" && <span role="status" className="text-sm text-amber-300">Railway Variables’da TezCheck qiymatlarini kiriting.</span>}
      {result === "failed" && <span role="status" className="text-sm text-red-300">Ulanish tasdiqlanmadi. TezCheck tokeni, kassa kodi va API holatini tekshiring.</span>}
    </div>
  );
}
