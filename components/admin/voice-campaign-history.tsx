"use client";

import { useState } from "react";
import { manageVoiceCampaign } from "@/lib/voice-sales/actions";
import { VoiceCallReview } from "@/components/admin/voice-call-review";

type Campaign = { campaign_id?: string; id?: string; call_name?: string; name?: string; status?: string; campaign_status?: string; counts?: { leads?: number; terminal_leads?: number } };
type Call = { intent_id?: string; conversation_id?: string | null; conversationId?: string | null; phone_number?: string | null; intent_type?: string | null; call_result?: string | null; status?: string | null; outcome?: string | null };

export function VoiceCampaignHistory({ configured }: { configured: boolean }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [calls, setCalls] = useState<Call[] | null>(null);
  async function load() {
    setOpen(true);
    if (campaigns) return;
    setLoading(true);
    setError("");
    try {
      if (!configured) throw new Error("ElevenLabs API key sozlanmagan.");
      const response = await fetch("/api/admin/voice-sales/campaigns", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Kampaniyalarni yuklab bo‘lmadi.");
      const rows = Array.isArray(data.campaigns) ? data.campaigns as Campaign[] : [];
      setCampaigns(rows.slice(0, 12));
      const groups = await Promise.all(rows.slice(0, 4).map(async (campaign) => {
        const id = campaign.campaign_id ?? campaign.id;
        if (!id) return [];
        const result = await fetch(`/api/admin/voice-sales/campaigns/${encodeURIComponent(id)}/calls`, { cache: "no-store" });
        const body = await result.json();
        if (!result.ok) throw new Error(body.error || "Qo‘ng‘iroqlarni yuklab bo‘lmadi.");
        return (Array.isArray(body.calls) ? body.calls as Call[] : []).map((call) => ({ ...call, campaignId: id }));
      }));
      setCalls(groups.flat().slice(0, 18));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kampaniyalarni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }
  return <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-semibold text-white">Kampaniyalar va qo‘ng‘iroqlar</h3><p className="mt-1 text-xs text-slate-500">Kampaniya tarixi va to‘rttagacha qo‘ng‘iroq guruhi faqat ochilganda yuklanadi.</p></div>
      <button type="button" onClick={() => open ? setOpen(false) : void load()} className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200">{open ? "Yopish" : "Tarixni ochish"}</button>
    </div>
    {open && <div className="mt-3">
      {loading && <p className="py-3 text-sm text-slate-400">Tarix yuklanmoqda…</p>}
      {error && <p className="py-3 text-sm text-rose-300">{error}</p>}
      {!loading && campaigns?.length === 0 && <p className="py-3 text-sm text-slate-500">Hozircha kampaniya yo‘q.</p>}
      {campaigns?.map((campaign, index) => {
        const id = campaign.campaign_id ?? campaign.id;
        const state = campaign.status ?? campaign.campaign_status ?? "draft";
        return <div key={id ?? index} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 py-3 text-sm">
          <div className="min-w-0"><p className="truncate text-slate-200">{campaign.call_name ?? campaign.name ?? id ?? "Kampaniya"}</p><p className="mt-1 text-xs text-slate-500">{campaign.counts?.leads ?? "—"} lead · {campaign.counts?.terminal_leads ?? 0} yakunlangan</p></div>
          <div className="flex items-center gap-2"><span className="text-slate-400">{state}</span>
            {id && (state === "active" || state === "running") && <CampaignAction id={id} action="pause" label="Pauza" />}
            {id && state === "paused" && <CampaignAction id={id} action="resume" label="Davom" />}
            {id && !["completed", "stopped", "failed", "stopping"].includes(state) && <CampaignAction id={id} action="stop" label="Bekor" danger />}
          </div>
        </div>;
      })}
      {calls && <div className="mt-5 border-t border-slate-700 pt-4"><h4 className="font-semibold text-white">So‘nggi qo‘ng‘iroqlar</h4><p className="mt-1 text-xs text-slate-500">Audio va transkript ElevenLabs retention yoqilgan qo‘ng‘iroqlarda chiqadi.</p>
        {calls.length ? calls.map((call, index) => {
          const conversationId = call.conversation_id ?? call.conversationId;
          return <div key={call.intent_id ?? conversationId ?? index} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 py-3 text-sm">
            <span className="text-slate-300">{call.phone_number ?? "Raqam yashirilgan"}</span><span className="text-slate-500">{call.intent_type ?? "Qo‘ng‘iroq"}</span>
            <span className={call.call_result === "answered" ? "text-emerald-300" : "text-slate-400"}>{call.call_result ?? call.status ?? call.outcome ?? "navbatda"}</span>
            {conversationId && <VoiceCallReview conversationId={conversationId} />}
          </div>;
        }) : <p className="py-3 text-sm text-slate-500">Qo‘ng‘iroq yozuvi topilmadi.</p>}
      </div>}
    </div>}
  </section>;
}

function CampaignAction({ id, action, label, danger = false }: { id: string; action: "pause" | "resume" | "stop"; label: string; danger?: boolean }) {
  return <form action={manageVoiceCampaign}><input type="hidden" name="campaignId" value={id} /><input type="hidden" name="campaignAction" value={action} /><button className={`rounded-md border px-2 py-1 text-xs ${danger ? "border-rose-900/60 text-rose-300 hover:bg-rose-500/10" : "border-slate-700 text-slate-300 hover:bg-slate-800"}`}>{label}</button></form>;
}
