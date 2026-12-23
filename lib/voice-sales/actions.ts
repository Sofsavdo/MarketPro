"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { createAdminClient } from "@/lib/supabase/server";
import { createClient } from "@/lib/supabase/server";
import { applyIzdoshSalesVoice, createIzdoshVoiceAgent, createOutboundCampaign, getConfiguredVoiceAgent, getElevenLabsStatus, updateCampaign } from "@/lib/voice-sales/elevenlabs";

export type VoiceCampaignActionState = { error: string | null; success: string | null };

export async function provisionVoiceAgent(_previous: VoiceCampaignActionState, _formData: FormData): Promise<VoiceCampaignActionState> {
  try {
    await requireAdmin();
    if (!process.env.ELEVENLABS_API_KEY) throw new Error("Avval Railway Variables’da ELEVENLABS_API_KEY (sk_ bilan boshlanuvchi maxfiy key) kiriting va deploy qiling.");
    const current = await getConfiguredVoiceAgent();
    if (current.agentId) {
      const status = await getElevenLabsStatus();
      if (status.agentReady) {
        const voice = await applyIzdoshSalesVoice(current.agentId);
        revalidatePath("/admin/ai-department/voice-sales");
        return { error: null, success: `Agent yangilandi: ${status.agentName || current.agentId} · ${voice.voiceName} · kurs ma’lumotlari va sotuv ssenariysi yangilandi` };
      }
    }
    const created = await createIzdoshVoiceAgent();
    const admin = await createAdminClient();
    const { error } = await admin.from("voice_sales_settings").upsert({ id: "default", agent_id: created.agentId, agent_name: created.agentName, updated_at: new Date().toISOString() });
    if (error) throw new Error(`Agent ElevenLabs’da yaratildi (${created.agentId}), ammo Supabase’da saqlanmadi: ${error.message}. Migratsiyani qo‘llang va yana urinib ko‘ring.`);
    revalidatePath("/admin/ai-department/voice-sales");
    return { error: null, success: `Agent yaratildi va ulandi: ${created.agentName} · ${created.voiceName} ayol ovozi · ${created.agentId}` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "ElevenLabs agentini yaratib bo‘lmadi.", success: null };
  }
}

export async function startVoiceCampaign(_previous: VoiceCampaignActionState, formData: FormData): Promise<VoiceCampaignActionState> {
  try {
    await requireAdmin();
    const status = await getElevenLabsStatus();
    if (!status.configured || !status.agentReady || !status.phoneReady || !status.phoneNumberId) throw new Error("ElevenLabs agent va unga biriktirilgan telefon liniyasi tayyor emas.");
    const name = String(formData.get("campaignName") ?? "").trim().slice(0, 90);
    const ids = formData.getAll("leadId").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (!name || ids.length === 0 || ids.length > 100) throw new Error("Kampaniya nomi va 1–100 ta lead tanlang.");

    const admin = await createAdminClient();
    const { data: leads, error } = await admin
      .from("profiles")
      .select("id, full_name, phone")
      .in("id", ids)
      .eq("voice_call_consent", true)
      .is("voice_call_opted_out_at", null);
    if (error) throw error;
    const eligible = (leads ?? []).filter((lead) => lead.phone && /^\+[1-9]\d{7,14}$/.test(lead.phone));
    if (!eligible.length) throw new Error("Tanlangan leadlarda rozilikli, xalqaro formatdagi telefon raqam topilmadi.");

    await createOutboundCampaign({
      name,
      agentId: status.agentId,
      phoneNumberId: status.phoneNumberId,
      phones: eligible.map((lead) => ({ phone: lead.phone!, name: lead.full_name || "Mijoz", userId: lead.id })),
    });
    revalidatePath("/admin/ai-department/voice-sales");
    return { error: null, success: `${eligible.length} ta lead kampaniyaga yuborildi.` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kampaniya yaratishda xato yuz berdi.", success: null };
  }
}

export async function updateMyVoiceCallConsent(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthorized");
  const consent = formData.get("voiceCallConsent") === "on";
  const admin = await createAdminClient();
  const { data: existing, error: readError } = await admin.from("profiles")
    .select("voice_call_consent").eq("id", user.id).maybeSingle();
  if (readError || !existing) throw new Error("Profilni yuklab bo‘lmadi.");
  const changes = consent
    ? { voice_call_consent: true, voice_call_consent_at: new Date().toISOString(), voice_call_opted_out_at: null }
    : { voice_call_consent: false, voice_call_opted_out_at: new Date().toISOString() };
  const { error } = await admin.from("profiles").update(changes).eq("id", user.id);
  if (error) throw error;
  revalidatePath("/profile");
}

export async function manageVoiceCampaign(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("campaignId") ?? "");
  const action = String(formData.get("campaignAction") ?? "");
  if (action !== "pause" && action !== "resume" && action !== "stop") throw new Error("Noma’lum kampaniya amali.");
  await updateCampaign(id, action);
  revalidatePath("/admin/ai-department/voice-sales");
}

export type VoiceQaActionState = { error: string | null; success: string | null };

export async function saveVoiceQaFinding(_previous: VoiceQaActionState, formData: FormData): Promise<VoiceQaActionState> {
  try {
    await requireAdmin();
    const language = String(formData.get("language") ?? "uz");
    const area = String(formData.get("area") ?? "conversation");
    const note = String(formData.get("note") ?? "").trim().slice(0, 4000);
    const correction = String(formData.get("correction") ?? "").trim().slice(0, 2000);
    if (!note) throw new Error("Topilgan holat yoki agent xatosini yozing.");
    const languageLabel = language === "ru" ? "Ruscha" : language === "mixed" ? "Aralash" : "O‘zbekcha";
    const areaLabels: Record<string, string> = {
      understanding: "Tushunish", language: "Til/sheva", response: "Javob sifati",
      sales: "Sotuv", latency: "Tezlik", tool: "Tool/harakat", other: "Boshqa",
    };
    const admin = await createAdminClient();
    const { error } = await admin.from("ai_tasks").insert({
      title: `Ovozli agent QA: ${areaLabels[area] || "Suhbat"} — ${languageLabel}`,
      description: `Sinov qaydi:\n${note}${correction ? `\n\nTaklif etilgan tuzatish:\n${correction}` : ""}`,
      brand: "izdosh_academy",
      priority: area === "sales" || area === "understanding" ? "high" : "normal",
      status: "backlog",
    });
    if (error) throw error;
    revalidatePath("/admin/ai-department/tasks");
    revalidatePath("/admin/ai-department/voice-sales");
    return { error: null, success: "Qayd AI Department → Tasklar ro‘yxatiga qo‘shildi." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "QA qaydini saqlab bo‘lmadi.", success: null };
  }
}
