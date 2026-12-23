"use client";

import { useState } from "react";
import { ConversationProvider, useConversation, useConversationStatus } from "@elevenlabs/react";
import { ExternalLink, LoaderCircle, Mic2, RotateCw, Square } from "lucide-react";

export function VoiceAgentPlayground({ agentId }: { agentId: string }) {
  const [connectionError, setConnectionError] = useState<string | null>(null);

  return (
    <ConversationProvider onError={(message) => setConnectionError(message)}>
      <VoiceTestPanel agentId={agentId} connectionError={connectionError} clearError={() => setConnectionError(null)} />
    </ConversationProvider>
  );
}

function VoiceTestPanel({ agentId, connectionError, clearError }: { agentId: string; connectionError: string | null; clearError: () => void }) {
  const { startSession, endSession, isSpeaking, isListening } = useConversation();
  const { status, message: statusMessage } = useConversationStatus();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setLoading(true);
    setError(null);
    clearError();
    try {
      const response = await fetch("/api/admin/voice-sales/signed-url", { cache: "no-store" });
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error(`Sinov API JSON qaytarmadi (HTTP ${response.status}). Railway’da so‘nggi deploy ishga tushganini tekshiring.`);
      }
      const data = await response.json();
      if (!response.ok || typeof data.signedUrl !== "string") throw new Error(data.error || "Sinov uchun imzolangan havola olinmadi.");
      startSession({ signedUrl: data.signedUrl });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Agentga ulanib bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    endSession();
    setLoading(false);
    setError(null);
    clearError();
  }

  const visibleError = error || connectionError || (status === "error" ? statusMessage : null);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/60">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-medium text-white"><Mic2 className="h-4 w-4 text-amber-400" /> Real-time browser testi</div>
        <button onClick={reset} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
          <RotateCw className="h-3.5 w-3.5" /> Sinovni tiklash
        </button>
      </div>
      <div className="flex min-h-80 flex-col items-center justify-center gap-4 p-5 text-center">
        {visibleError ? <>
          <p role="alert" className="max-w-xl text-sm text-rose-300">{visibleError}</p>
          <button onClick={() => void start()} disabled={loading || !agentId} className="rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-60">Qayta ulanish</button>
        </> : status === "connected" ? <>
          <div className={`flex h-20 w-20 items-center justify-center rounded-full ${isSpeaking ? "bg-lime-400/20 text-lime-300" : "bg-sky-400/15 text-sky-300"}`}><Mic2 className="h-8 w-8" /></div>
          <p className="font-semibold text-white">{isSpeaking ? "Agent gapiryapti…" : isListening ? "Sizni tinglayapman…" : "Suhbat davom etmoqda"}</p>
          <p className="text-sm text-slate-400">O‘zbekcha yoki ruscha gapiring. To‘xtatish uchun quyidagi tugmani bosing.</p>
          <button onClick={endSession} className="inline-flex items-center gap-2 rounded-lg bg-rose-500 px-4 py-2 text-sm font-semibold text-white"><Square className="h-4 w-4" /> Suhbatni tugatish</button>
        </> : status === "connecting" || loading ? <>
          <LoaderCircle className="h-8 w-8 animate-spin text-lime-300" />
          <p className="text-sm text-slate-300">Agentga ulanmoqda…</p>
        </> : <>
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-lime-400/10 text-lime-300"><Mic2 className="h-8 w-8" /></div>
          <div><p className="font-semibold text-white">Agent bilan sinov suhbatini boshlang</p><p className="mt-1 text-sm text-slate-400">Tugmani bosganda mikrofon ruxsati so‘raladi. Telefon liniyasi kerak emas.</p></div>
          <button onClick={() => void start()} disabled={loading || !agentId} className="rounded-lg bg-lime-400 px-5 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-60">Suhbatni boshlash</button>
        </>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-4 py-3 text-xs text-slate-500">
        <span>{status === "connected" ? "Mikrofon faol · brauzer orqali to‘g‘ridan-to‘g‘ri ulangan" : "Mikrofon uchun ruxsat bering. Telefon liniyasi kerak emas."}</span>
        {agentId && <a href={`https://elevenlabs.io/app/talk-to?agent_id=${encodeURIComponent(agentId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-slate-400 hover:text-white">ElevenLabs test oynasi <ExternalLink className="h-3 w-3" /></a>}
      </div>
    </div>
  );
}
