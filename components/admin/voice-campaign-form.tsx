"use client";

import { useActionState } from "react";
import { startVoiceCampaign } from "@/lib/voice-sales/actions";

type Lead = { id: string; full_name: string | null; phone: string | null };
type Prospect = Lead & { voice_call_consent_at: string | null; voice_call_consent_source: string | null };

export function VoiceCampaignForm({ leads, prospects, disabled }: { leads: Lead[]; prospects: Prospect[]; disabled: boolean }) {
  const [state, formAction, pending] = useActionState(startVoiceCampaign, { error: null, success: null });
  return (
    <form action={formAction} className="space-y-4">
      <label className="block space-y-1.5 text-sm text-slate-300">
        <span>Kampaniya nomi</span>
        <input name="campaignName" required maxLength={90} placeholder="Masalan: Marketing kursi — dekabr leadlari" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-amber-500" />
      </label>
      <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-slate-800 p-2">
        {leads.map((lead) => <label key={lead.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-800/70">
          <input type="checkbox" name="leadId" value={lead.id} className="accent-amber-500" />
          <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{lead.full_name || "Ismsiz lead"}</span>
          <span className="text-[10px] text-sky-300">Izdosh lead</span><span className="text-xs text-slate-500">{lead.phone}</span>
        </label>)}
        {prospects.map((lead) => <label key={lead.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-800/70">
          <input type="checkbox" name="prospectId" value={lead.id} className="accent-amber-500" />
          <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{lead.full_name || "Nomsiz sovuq kontakt"}</span>
          <span className="text-[10px] text-amber-300">Sovuq baza</span><span className="text-xs text-slate-500">{lead.phone}</span>
        </label>)}
        {!leads.length && !prospects.length && <p className="p-3 text-sm text-slate-500">Hozircha rozilik hujjati bor kontakt yo‘q.</p>}
      </div>
      {state.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-300">{state.success}</p>}
      <button type="submit" disabled={disabled || (!leads.length && !prospects.length) || pending} className="rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40">
        {pending ? "Kampaniya yuborilmoqda…" : disabled ? "Avval ElevenLabs liniyasini ulang" : "Tanlangan leadlarga qo‘ng‘iroq boshlash"}
      </button>
      <p className="text-xs leading-5 text-slate-500">1–200 ta kontakt tanlang. Sovuq bazaga reklama ekanini ochiq aytadigan alohida kirish xabari ishlatiladi; Campaign Manager qayta urinish va qo‘ng‘iroq vaqtini boshqaradi.</p>
    </form>
  );
}
