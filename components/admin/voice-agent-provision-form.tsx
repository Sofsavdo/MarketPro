"use client";

import { useActionState } from "react";
import { provisionVoiceAgent, type VoiceCampaignActionState } from "@/lib/voice-sales/actions";

export function VoiceAgentProvisionForm({ configured, ready }: { configured: boolean; ready: boolean }) {
  const [state, action, pending] = useActionState<VoiceCampaignActionState, FormData>(provisionVoiceAgent, { error: null, success: null });
  if (!configured) return <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm text-amber-200">Agent yaratish uchun Railway’da ELEVENLABS_API_KEY sozlang va deploy qiling.</p>;
  return <form action={action} className="mt-4 rounded-xl border border-sky-500/20 bg-sky-500/5 p-4">
    <p className="text-sm text-sky-100">{ready ? "Agentning ovozini muloyim, ravon ayol ovoziga yangilang." : "ElevenLabs API kalitidan foydalanib, Izdosh uchun sotuv agentini avtomatik yarating. Ravon, muloyim ayol ovozi tanlanadi va agent ID Supabase’da saqlanadi."}</p>
    <button disabled={pending} className="mt-3 rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-60">
      {pending ? "Agent ovozi sozlanmoqda…" : ready ? "Ayol ovozini agentga qo‘llash" : "ElevenLabs agentini avtomatik yaratish"}
    </button>
    {state.error && <p role="alert" className="mt-3 text-sm text-rose-300">{state.error}</p>}
    {state.success && <p role="status" className="mt-3 text-sm text-emerald-300">{state.success}</p>}
  </form>;
}
