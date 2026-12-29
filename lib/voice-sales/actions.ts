"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { createAdminClient } from "@/lib/supabase/server";
import { createClient } from "@/lib/supabase/server";
import { createConversation, sendChatMessage } from "@/lib/ai-department/chat-actions";
import { applyIzdoshSalesVoice, createIzdoshVoiceAgent, createOutboundCampaign, getConfiguredVoiceAgent, getElevenLabsStatus, updateCampaign } from "@/lib/voice-sales/elevenlabs";
import { SALES_ROP_PROMPT } from "@/lib/voice-sales/rop-prompt";

export type VoiceCampaignActionState = { error: string | null; success: string | null };

export async function provisionVoiceAgent(_previous: VoiceCampaignActionState, _formData: FormData): Promise<VoiceCampaignActionState> {
  void _previous;
  void _formData;
  try {
    await requireAdmin();
    if (!process.env.ELEVENLABS_API_KEY) throw new Error("Avval Railway Variables’da ELEVENLABS_API_KEY (sk_ bilan boshlanuvchi maxfiy key) kiriting va deploy qiling.");
    const admin = await createAdminClient();
    const { error: ropError } = await admin.from("ai_agents").upsert({
      key: "sales_rop",
      name: "Savdo ROP",
      role_title: "Online savdo, ta’lim kurslari va AI qo‘ng‘iroqlar sifat nazorati rahbari",
      system_prompt: SALES_ROP_PROMPT,
    }, { onConflict: "key" });
    if (ropError) throw new Error(`Savdo ROP yo‘riqnomasini yangilab bo‘lmadi: ${ropError.message}`);
    const current = await getConfiguredVoiceAgent();
    if (current.agentId) {
      const status = await getElevenLabsStatus();
      if (status.agentReady) {
        const voice = await applyIzdoshSalesVoice(current.agentId);
        revalidatePath("/admin/voice-sales");
        return { error: null, success: `Agent yangilandi: ${status.agentName || current.agentId} · ${voice.voiceName} · kurs ma’lumotlari va sotuv ssenariysi yangilandi` };
      }
    }
    const created = await createIzdoshVoiceAgent();
    const { error } = await admin.from("voice_sales_settings").upsert({ id: "default", agent_id: created.agentId, agent_name: created.agentName, updated_at: new Date().toISOString() });
    if (error) throw new Error(`Agent ElevenLabs’da yaratildi (${created.agentId}), ammo Supabase’da saqlanmadi: ${error.message}. Migratsiyani qo‘llang va yana urinib ko‘ring.`);
    revalidatePath("/admin/voice-sales");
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
    const prospectIds = formData.getAll("prospectId").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (!name || ids.length + prospectIds.length === 0 || ids.length + prospectIds.length > 200) throw new Error("Kampaniya nomi va 1–200 ta rozilikli kontakt tanlang.");

    const admin = await createAdminClient();
    const { data: leads, error } = ids.length ? await admin
      .from("profiles")
      .select("id, full_name, phone")
      .in("id", ids)
      .eq("voice_call_consent", true)
      .is("voice_call_opted_out_at", null) : { data: [], error: null };
    if (error) throw error;
    const { data: prospects, error: prospectError } = prospectIds.length
      ? await admin.from("voice_sales_prospects").select("id, full_name, phone").in("id", prospectIds).eq("voice_call_consent", true).is("voice_call_opted_out_at", null)
      : { data: [], error: null };
    if (prospectError) throw prospectError;
    const existingPhones = (leads ?? []).filter((lead) => lead.phone && /^\+[1-9]\d{7,14}$/.test(lead.phone))
      .map((lead) => ({ phone: lead.phone!, name: lead.full_name || "Mijoz", userId: lead.id, leadType: "warm" as const }));
    const coldPhones = (prospects ?? []).filter((lead) => lead.phone && /^\+[1-9]\d{7,14}$/.test(lead.phone))
      .map((lead) => ({ phone: lead.phone!, name: lead.full_name || "Mijoz", userId: lead.id, leadType: "cold" as const }));
    const byPhone = new Map([...existingPhones, ...coldPhones].map((lead) => [lead.phone, lead]));
    const eligible = [...byPhone.values()];
    if (!eligible.length) throw new Error("Tanlangan kontaktlarda amaldagi rozilikli, xalqaro formatdagi telefon raqam topilmadi.");

    await createOutboundCampaign({
      name,
      agentId: status.agentId,
      phoneNumberId: status.phoneNumberId,
      phones: eligible,
    });
    revalidatePath("/admin/voice-sales");
    return { error: null, success: `${eligible.length} ta lead kampaniyaga yuborildi.` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Kampaniya yaratishda xato yuz berdi.", success: null };
  }
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') { field += '"'; i++; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { fields.push(field.trim()); field = ""; }
    else field += char;
  }
  fields.push(field.trim());
  return fields;
}

function normalizePhone(value: string) {
  let phone = value.replace(/[\s().-]/g, "");
  if (phone.startsWith("00")) phone = `+${phone.slice(2)}`;
  if (!phone.startsWith("+") && /^\d{9}$/.test(phone)) phone = `+998${phone}`;
  else if (!phone.startsWith("+") && /^998\d{9}$/.test(phone)) phone = `+${phone}`;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : "";
}

export async function importColdVoiceLeads(_previous: VoiceCampaignActionState, formData: FormData): Promise<VoiceCampaignActionState> {
  try {
    await requireAdmin();
    const file = formData.get("csvFile");
    if (!(file instanceof File) || file.size < 1 || file.size > 900_000) throw new Error("900 KB gacha bo‘lgan CSV fayl yuklang.");
    const lines = (await file.text()).replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
    if (lines.length < 2 || lines.length > 201) throw new Error("CSV header va 1–200 ta kontakt qatori bo‘lishi kerak.");
    const header = parseCsvLine(lines[0]).map((value) => value.toLowerCase());
    const index = (key: string) => header.indexOf(key);
    const phoneIndex = index("phone");
    const nameIndex = index("name");
    const dateIndex = index("consent_date");
    const sourceIndex = index("consent_source");
    if ([phoneIndex, dateIndex, sourceIndex].some((value) => value < 0)) throw new Error("Ustunlar: phone,name,consent_date,consent_source. Rozilik sanasi va manbasi shart.");
    const seen = new Set<string>();
    const rows = lines.slice(1).map((line, rowIndex) => {
      const values = parseCsvLine(line);
      const phone = normalizePhone(values[phoneIndex] ?? "");
      const consentAt = new Date(values[dateIndex] ?? "");
      const source = (values[sourceIndex] ?? "").trim().slice(0, 500);
      if (!phone) throw new Error(`${rowIndex + 2}-qator: telefon raqami xalqaro formatda emas.`);
      if (seen.has(phone)) throw new Error(`${rowIndex + 2}-qator: takroriy telefon raqami.`);
      if (Number.isNaN(consentAt.getTime()) || consentAt.getTime() > Date.now()) throw new Error(`${rowIndex + 2}-qator: rozilik sanasi noto‘g‘ri yoki kelajakda.`);
      if (!source) throw new Error(`${rowIndex + 2}-qator: rozilik manbasi bo‘sh.`);
      seen.add(phone);
      return { phone, full_name: (values[nameIndex] ?? "").trim().slice(0, 120) || null, voice_call_consent: true, voice_call_consent_at: consentAt.toISOString(), voice_call_consent_source: source, lead_temperature: "cold" as const };
    });
    const admin = await createAdminClient();
    const { data, error } = await admin.from("voice_sales_prospects").upsert(rows, { onConflict: "phone", ignoreDuplicates: true }).select("id");
    if (error) throw error;
    revalidatePath("/admin/voice-sales");
    return { error: null, success: `${data?.length ?? 0} ta sovuq kontakt import qilindi. Takroriy raqamlar qayta faollashtirilmadi.` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Sovuq bazani import qilib bo‘lmadi.", success: null };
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
  revalidatePath("/admin/voice-sales");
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
    const configuredProvider = process.env.AI_DEPARTMENT_PROVIDER?.toLowerCase();
    const provider = configuredProvider ?? (process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.GEMINI_API_KEY ? "gemini" : "none");
    if (provider === "anthropic" && !process.env.ANTHROPIC_API_KEY) {
      throw new Error("AI yordamchi uchun Railway’da ANTHROPIC_API_KEY sozlanmagan.");
    }
    if (provider === "gemini" && !process.env.GEMINI_API_KEY) {
      throw new Error("AI yordamchi uchun Railway’da GEMINI_API_KEY sozlanmagan.");
    }
    if (provider !== "anthropic" && provider !== "gemini") {
      throw new Error("AI yordamchi provider sozlanmagan. AI Department holatini tekshiring.");
    }
    const conversationId = await createConversation();
    await sendChatMessage(
      conversationId,
      `OVOZLI AGENT QA QAYDI — ${languageLabel} / ${areaLabels[area] || "Suhbat"}

ROP va tegishli ichki rollarni jalb qilib, qaydni tekshir. Dalil va taxminni ajrat. Mijoz nimani aytdi, agent nimaga noto‘g‘ri javob berdi, sotuv qayerda yo‘qolishi mumkin va buni tuzatishning eng kichik yo‘lini qisqa yoz.

Faqat qayta-qayta ishlatiladigan, faktlarni o‘zgartirmaydigan xulq yoki skript tuzatishi dalil bilan tasdiqlansa update_voice_sales_guidance orqali ovozli agentga qo‘lla. Agar qayd yetarli bo‘lmasa, agentni o‘zgartirma va qanday sinov kerakligini so‘ra. Qo‘lda bajariladigan task yaratma.

Sinov qaydi:
${note}${correction ? `\n\nAdmin kutgan javob yoki tuzatish:\n${correction}` : ""}`,
    );
    revalidatePath("/admin/voice-sales");
    revalidatePath("/admin/ai-department");
    return { error: null, success: "Qayd AI yordamchiga yuborildi. Tahlil natijasi AI yordamchi suhbatlarida chiqadi." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "QA qaydini saqlab bo‘lmadi.", success: null };
  }
}
