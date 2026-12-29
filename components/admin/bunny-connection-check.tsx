"use client";

import { useState } from "react";
import { CheckCircle2, CircleAlert, LoaderCircle, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";

type Result = {
  libraryConfigured: boolean;
  apiKeyConfigured: boolean;
  tokenAuthKeyConfigured: boolean;
  apiReachable: boolean;
  error?: "missing_configuration" | "unauthorized" | "library_not_found" | "bunny_unavailable";
};

const errorCopy: Record<NonNullable<Result["error"]>, string> = {
  missing_configuration: "Railway Variables’da BUNNY_STREAM_LIBRARY_ID va BUNNY_STREAM_API_KEY ni kiriting.",
  unauthorized: "Bunny API kaliti rad etildi. To‘g‘ri Stream API keyni Railway’da yangilang.",
  library_not_found: "Library ID topilmadi. Bunny Stream’dagi video library ID’ni tekshiring.",
  bunny_unavailable: "Bunny API javob bermadi. Tarmoq yoki Bunny xizmat holatini tekshirib, qayta urinib ko‘ring.",
};

export function BunnyConnectionCheck() {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function check() {
    setPending(true);
    setResult(null);
    try {
      const response = await fetch("/api/admin/bunny/status", { cache: "no-store" });
      const data = await response.json().catch(() => null) as Result | null;
      if (!response.ok || !data) {
        setResult({ libraryConfigured: false, apiKeyConfigured: false, tokenAuthKeyConfigured: false, apiReachable: false, error: "bunny_unavailable" });
      } else {
        setResult(data);
      }
    } catch {
      setResult({ libraryConfigured: false, apiKeyConfigured: false, tokenAuthKeyConfigured: false, apiReachable: false, error: "bunny_unavailable" });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Radio className="h-4 w-4 text-amber-400" /> Bunny Stream ulanishi
          </h3>
          <p className="mt-1 text-xs leading-5 text-slate-400">Yuklashni boshlashdan oldin Railway sozlamalari va API kalitini tekshiring.</p>
        </div>
        <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={pending} onClick={check}>
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />}
          {pending ? "Tekshirilmoqda..." : "Ulanishni tekshirish"}
        </Button>
      </div>
      {result && (
        <div className={`mt-3 flex items-start gap-2 rounded-lg border p-3 text-xs leading-5 ${result.apiReachable && result.tokenAuthKeyConfigured ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-200" : "border-amber-500/30 bg-amber-500/5 text-amber-100"}`} role="status">
          {result.apiReachable && result.tokenAuthKeyConfigured
            ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>
            {result.apiReachable
              ? result.tokenAuthKeyConfigured
                ? "Ulandi. Library, API kaliti va video player token kaliti sozlangan."
                : "API ulandi, ammo BUNNY_STREAM_TOKEN_AUTH_KEY yo‘q. Player token imzosi sozlanmagan."
              : errorCopy[result.error ?? "bunny_unavailable"]}
          </span>
        </div>
      )}
    </section>
  );
}
