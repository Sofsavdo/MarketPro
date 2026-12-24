"use client";

import { useActionState } from "react";
import { importColdVoiceLeads, type VoiceCampaignActionState } from "@/lib/voice-sales/actions";

export function ColdLeadImportForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<VoiceCampaignActionState, FormData>(importColdVoiceLeads, { error: null, success: null });
  return <form action={action} className="mt-3 space-y-3">
    <label className="block text-xs text-slate-400">CSV (900 KB gacha): <code>phone,name,consent_date,consent_source</code>
      <input name="csvFile" type="file" accept=".csv,text/csv" required disabled={disabled || pending} className="mt-2 block w-full text-xs text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-slate-200" />
    </label>
    <button disabled={disabled || pending} className="rounded-lg border border-amber-500/40 px-3 py-2 text-sm text-amber-200 disabled:opacity-50">{pending ? "Tekshirilmoqda…" : "Rozilikli sovuq bazani import qilish"}</button>
    {state.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}
    {state.success && <p role="status" className="text-sm text-emerald-300">{state.success}</p>}
    <p className="text-[11px] leading-5 text-slate-500">Misol: <code>+998901234567,Ali,2026-12-20,landing form #42</code>. Rozilikni tasdiqlovchi asl manbani CRM’da saqlang. Roziliksiz raqamlar import qilinmaydi.</p>
  </form>;
}
