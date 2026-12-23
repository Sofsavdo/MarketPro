"use client";

import Script from "next/script";
import { createElement, useEffect, useState } from "react";
import { ExternalLink, LoaderCircle, Mic2, RotateCw } from "lucide-react";

type EmbedElement = HTMLElement & { setAttribute(name: string, value: string): void };

export function VoiceAgentPlayground({ agentId }: { agentId: string }) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [widgetReady, setWidgetReady] = useState(false);

  async function refreshSession() {
    setLoading(true);
    setError(null);
    setSignedUrl(null);
    try {
      const response = await fetch("/api/admin/voice-sales/signed-url", { cache: "no-store" });
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error(`Sinov API JSON qaytarmadi (HTTP ${response.status}). Sahifani yangilang; muammo qolsa Railway Deployments’da eng so‘nggi commit ishga tushganini tekshiring.`);
      }
      const data = await response.json();
      if (!response.ok || !data.signedUrl) throw new Error(data.error || "Signed URL olinmadi.");
      setSignedUrl(data.signedUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Test sessiyasini ochib bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refreshSession(); }, []);

  const widget = signedUrl
    ? createElement("elevenlabs-convai", {
        key: signedUrl,
        "signed-url": signedUrl,
        variant: "expanded",
        "start-call-text": "Suhbatni boshlash",
        "end-call-text": "Suhbatni tugatish",
        "listening-text": "Sizni tinglayapman…",
        "speaking-text": "Agent gapiryapti…",
        style: { display: "block", width: "100%", minHeight: 320 },
      } as any)
    : null;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/60">
      <Script
        src="https://unpkg.com/@elevenlabs/convai-widget-embed@0.34.1/dist/index.js"
        strategy="afterInteractive"
        onReady={() => {
          if (customElements.get("elevenlabs-convai")) setWidgetReady(true);
          else void customElements.whenDefined("elevenlabs-convai").then(() => setWidgetReady(true));
        }}
        onError={() => setError("ElevenLabs sinov oynasi yuklanmadi. Brauzerda unpkg.com bloklanmaganini tekshiring yoki sahifani qayta yuklang.")}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-medium text-white"><Mic2 className="h-4 w-4 text-amber-400" /> Real-time browser testi</div>
        <button onClick={() => void refreshSession()} disabled={loading} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50">
          <RotateCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Sessiyani yangilash
        </button>
      </div>
      <div className="min-h-72 p-3 sm:p-5">
        {loading ? <div className="flex min-h-60 items-center justify-center gap-2 text-sm text-slate-400"><LoaderCircle className="h-4 w-4 animate-spin" /> Agentga xavfsiz ulanish…</div>
          : error ? <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-center"><p className="max-w-lg text-sm text-rose-300">{error}</p><button onClick={() => void refreshSession()} className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950">Qayta ulanish</button></div>
          : !widgetReady ? <div className="flex min-h-60 items-center justify-center gap-2 text-sm text-slate-400"><LoaderCircle className="h-4 w-4 animate-spin" /> Sinov oynasi yuklanmoqda…</div>
            : <div className="flex min-h-60 w-full justify-center">{widget}</div>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-4 py-3 text-xs text-slate-500">
        <span>Mikrofon uchun ruxsat bering. Telefon liniyasi kerak emas.</span>
        {agentId && <a href={`https://elevenlabs.io/app/talk-to?agent_id=${encodeURIComponent(agentId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-slate-400 hover:text-white">ElevenLabs test oynasi <ExternalLink className="h-3 w-3" /></a>}
      </div>
    </div>
  );
}
