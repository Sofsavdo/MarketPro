"use client";

import { useActionState } from "react";
import { startVoiceCampaign } from "@/lib/voice-sales/actions";

type Lead = { id: string; full_name: string | null; phone: string | null };

export function VoiceCampaignForm({ leads, disabled }: { leads: Lead[]; disabled: boolean }) {
  const [state, formAction, pending] = useActionState(startVoiceCampaign, { error: null, success: null });
  return (
    <form action={formAction} className="space-y-4">
      <label className="block space-y-1.5 text-sm text-slate-300">
        <span>Kampaniya nomi</span>
        <input name="campaignName" required maxLength={90} placeholder="Masalan: Marketing kursi — dekabr leadlari" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-amber-500" />
      </label>
      <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-slate-800 p-2">
        {leads.length ? leads.map((lead) => <label key={lead.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-800/70">
          <input type="checkbox" name="leadId" value={lead.id} className="accent-amber-500" />
          <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{lead.full_name || "Ismsiz lead"}</span>
          <span className="text-xs text-slate-500">{lead.phone}</span>
        </label>) : <p className="p-3 text-sm text-slate-500">Qo‘ng‘iroq roziligi bor va raqami saqlangan lead hozircha yo‘q.</p>}
      </div>
      {state.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-300">{state.success}</p>}
      <button type="submit" disabled={disabled || !leads.length || pending} className="rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40">
        {pending ? "Kampaniya yuborilmoqda…" : disabled ? "Avval ElevenLabs liniyasini ulang" : "Tanlangan leadlarga qo‘ng‘iroq boshlash"}
      </button>
      <p className="text-xs leading-5 text-slate-500">Campaign Manager’da retry va qo‘ng‘iroq oynalarini sozlang. Ushbu tugma tanlangan raqamlarga kampaniyani yuboradi.</p>
    </form>
  );
}
