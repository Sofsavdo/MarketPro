"use client";

import { useState } from "react";

type TranscriptLine = { role?: string; message?: string; time_in_call_secs?: number };

export function VoiceCallReview({ conversationId }: { conversationId: string }) {
  const [open, setOpen] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function showReview() {
    setOpen((value) => !value);
    if (transcript || loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/voice-sales/conversations/${encodeURIComponent(conversationId)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Qo‘ng‘iroq ma’lumotini olib bo‘lmadi.");
      setTranscript(Array.isArray(data.transcript) ? data.transcript : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Qo‘ng‘iroq ma’lumotini olib bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }

  return <div className="mt-2 w-full">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => void showReview()} className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800">{open ? "Yopish" : "Yozuv va transkript"}</button>
      <audio controls preload="none" className="h-8 max-w-full" src={`/api/admin/voice-sales/conversations/${encodeURIComponent(conversationId)}/audio`} />
    </div>
    {open && <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-sm">
      {loading ? <p className="text-slate-400">Transkript yuklanmoqda…</p> : error ? <p className="text-rose-300">{error}</p> : transcript?.length ? <ol className="max-h-80 space-y-2 overflow-auto">{transcript.map((line, index) => <li key={index}><span className="mr-2 text-xs text-slate-500">{line.role === "agent" ? "Operator" : "Mijoz"}</span><span className="text-slate-200">{line.message}</span></li>)}</ol> : <p className="text-slate-400">ElevenLabs’da yozuv yoki transkript saqlanmagan bo‘lishi mumkin.</p>}
    </div>}
  </div>;
}
