"use client";

import { useActionState } from "react";
import { Link } from "@/i18n/navigation";
import { saveVoiceQaFinding } from "@/lib/voice-sales/actions";

export function VoiceQaFeedbackForm() {
  const [state, action, pending] = useActionState(saveVoiceQaFinding, { error: null, success: null });
  return <form action={action} className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1 text-xs text-slate-400"><span>Sinov tili</span><select name="language" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200"><option value="uz">O‘zbekcha</option><option value="ru">Ruscha</option><option value="mixed">O‘zbekcha + ruscha</option></select></label>
      <label className="space-y-1 text-xs text-slate-400"><span>Muammo turi</span><select name="area" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200"><option value="understanding">Gapni noto‘g‘ri tushundi</option><option value="language">Til yoki sheva</option><option value="response">Javob sifati / keraksiz gap</option><option value="sales">Sotuv / e’tiroz</option><option value="latency">Javob kechikishi</option><option value="tool">Noto‘g‘ri tool yoki va’da</option><option value="other">Boshqa</option></select></label>
    </div>
    <label className="block space-y-1 text-xs text-slate-400"><span>Agent qaysi joyda xato qildi? Imkon bo‘lsa, siz aytgan gap va agent javobini yozing.</span><textarea name="note" required maxLength={4000} rows={3} placeholder="Mijoz: ‘Aaa, haligi, kursni ...’\nAgent: ..." className="w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600" /></label>
    <label className="block space-y-1 text-xs text-slate-400"><span>Qanday javob bergani ma’qul edi?</span><textarea name="correction" maxLength={2000} rows={2} className="w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600" /></label>
    {state.error && <p role="alert" className="text-sm text-rose-300">{state.error}</p>}
    {state.success && <p role="status" className="text-sm text-emerald-300">{state.success} <Link href="/admin/ai-department" className="font-semibold underline underline-offset-2">Suhbatni ochish</Link></p>}
    <button disabled={pending} className="rounded-lg border border-amber-500/40 px-3 py-2 text-sm font-medium text-amber-300 hover:bg-amber-500/10 disabled:opacity-50">{pending ? "AI’ga yuborilmoqda…" : "AI yordamchiga tahlil uchun yuborish"}</button>
  </form>;
}
