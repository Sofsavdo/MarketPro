const API_ROOT = "https://api.elevenlabs.io/v1";
import { createAdminClient } from "@/lib/supabase/server";

export type ElevenLabsStatus = {
  configured: boolean;
  agentId: string;
  agentName?: string;
  agentReady: boolean;
  phoneNumberId?: string;
  phoneNumber?: string;
  phoneReady: boolean;
  inboundReady: boolean;
  error?: string;
  phoneError?: string;
};

export async function getConfiguredVoiceAgent() {
  const admin = await createAdminClient();
  const { data, error } = await admin.from("voice_sales_settings").select("agent_id, agent_name").eq("id", "default").maybeSingle();
  if (!error && data?.agent_id) return { agentId: data.agent_id, agentName: data.agent_name ?? undefined };
  return { agentId: process.env.ELEVENLABS_AGENT_ID || "", agentName: undefined };
}

async function elevenLabs(path: string, init?: RequestInit) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY sozlanmagan");
  if (!key.startsWith("sk_")) {
    throw new Error("ELEVENLABS_API_KEY noto‘g‘ri: Railway’ga API key ID emas, ElevenLabs’da yaratilgan sk_ bilan boshlanuvchi API key kiriting.");
  }
  const apiRoot = path.startsWith("/v2/") ? "https://api.elevenlabs.io" : API_ROOT;
  const response = await fetch(`${apiRoot}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "xi-api-key": key,
      "content-type": "application/json",
      ...init?.headers,
    },
  });
  const rawBody = await response.text();
  let body: any = {};
  if (rawBody) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      if (response.ok) throw new Error(`ElevenLabs HTTP ${response.status}: JSON bo‘lmagan javob qaytdi.`);
    }
  } else if (response.ok && response.status !== 204) {
    throw new Error(`ElevenLabs HTTP ${response.status}: javob bo‘sh.`);
  }
  if (!response.ok) {
    const detail = body?.detail?.message ?? body?.detail ?? body?.message;
    const detailText = typeof detail === "string"
      ? detail
      : Array.isArray(detail)
        ? detail.map((item: any) => `${Array.isArray(item?.loc) ? item.loc.join(".") : "field"}: ${item?.msg ?? JSON.stringify(item)}`).join("; ")
        : detail && typeof detail === "object"
          ? JSON.stringify(detail)
          : typeof body?.message === "string" ? body.message : "";
    throw new Error(`ElevenLabs ${path} HTTP ${response.status}${detailText ? `: ${detailText}` : rawBody.startsWith("<!DOCTYPE") ? " (JSON emas javob qaytdi)" : ""}`);
  }
  return body;
}
export async function getElevenLabsStatus(): Promise<ElevenLabsStatus> {
  const saved = await getConfiguredVoiceAgent();
  const agentId = saved.agentId;
  if (!process.env.ELEVENLABS_API_KEY) {
    return { configured: false, agentId, agentReady: false, phoneReady: false, inboundReady: false };
  }
  if (!agentId) return { configured: true, agentId: "", agentReady: false, phoneReady: false, inboundReady: false, error: "ElevenLabs agent hali yaratilmagan. Quyidagi tugma orqali avtomatik yarating." };
  try {
    const agent = await elevenLabs(`/convai/agents/${agentId}`);
    let phoneResponse: any = { phone_numbers: [] };
    let assignedResponse: any = { phone_numbers: [] };
    let phoneError: string | undefined;
    try {
      [phoneResponse, assignedResponse] = await Promise.all([
        elevenLabs("/convai/phone-numbers"),
        elevenLabs(`/convai/phone-numbers?agent_id=${encodeURIComponent(agentId)}`),
      ]);
    } catch (error) {
      phoneError = error instanceof Error ? error.message : "ElevenLabs telefon liniyalarini tekshirib bo‘lmadi";
    }
    const numbers = Array.isArray(phoneResponse) ? phoneResponse : phoneResponse.phone_numbers ?? [];
    const assigned = Array.isArray(assignedResponse) ? assignedResponse : assignedResponse.phone_numbers ?? [];
    const requestedId = process.env.ELEVENLABS_PHONE_NUMBER_ID;
    const phone = requestedId
      ? numbers.find((item: any) => item.phone_number_id === requestedId)
      : assigned[0] ?? numbers[0];
    const inboundReady = Boolean(phone && assigned.some((item: any) => item.phone_number_id === phone.phone_number_id));
    return {
      configured: true,
      agentId,
      agentName: agent.name,
      agentReady: Boolean(agent.agent_id),
      phoneNumberId: phone?.phone_number_id,
      phoneNumber: phone?.phone_number,
      phoneReady: Boolean(phone),
      inboundReady,
      phoneError,
    };
  } catch (error) {
    return {
      configured: true,
      agentId,
      agentReady: false,
      phoneReady: false,
      inboundReady: false,
      error: error instanceof Error ? error.message : "ElevenLabs ulanishida xato",
    };
  }
}

export async function listCampaigns() {
  const response = await elevenLabs("/convai/outbound-campaigns/campaigns?page_size=12");
  return Array.isArray(response) ? response : response.campaigns ?? [];
}

export async function updateCampaign(campaignId: string, action: "pause" | "resume" | "stop") {
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(campaignId)) throw new Error("Kampaniya identifikatori noto‘g‘ri.");
  return elevenLabs(`/convai/outbound-campaigns/campaigns/${campaignId}/${action}`, { method: "POST" });
}

export async function listCampaignCalls(campaignId: string) {
  const response = await elevenLabs(`/convai/outbound-campaigns/campaigns/${campaignId}/calls?page_size=20`);
  return Array.isArray(response) ? response : response.calls ?? [];
}

export async function getVoiceConversation(conversationId: string) {
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(conversationId)) throw new Error("Suhbat identifikatori noto‘g‘ri.");
  return elevenLabs(`/convai/conversations/${conversationId}`);
}

export async function createAgentTestSignedUrl() {
  const { agentId } = await getConfiguredVoiceAgent();
  if (!agentId) throw new Error("ElevenLabs agent yaratilmagan. Admin paneldan agentni yarating.");
  const response = await elevenLabs(`/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`);
  if (typeof response.signed_url !== "string") throw new Error("ElevenLabs signed URL qaytarmadi.");
  return response.signed_url as string;
}

async function selectFemaleSalesVoice() {
  // Prefer a voice explicitly labelled for Uzbek; if the account has none,
  // choose a warm, calm, professional female voice from the same ElevenLabs account.
  const requestVoices = async (query: string) => {
    const response = await elevenLabs(`/v2/voices?${query}&page_size=100&include_total_count=false`);
    return Array.isArray(response.voices) ? response.voices : [];
  };
  let voices: any[] = [];
  try {
    voices = await requestVoices("gender=female&language=uz");
    if (!voices.length) voices = await requestVoices("gender=female");
  } catch (error) {
    throw new Error(`ElevenLabs ayol ovozlarini topib bo‘lmadi: ${error instanceof Error ? error.message : "ovozlar ro‘yxati xatosi"}`);
  }
  voices = voices.filter((voice) => voice?.voice_id && String(voice?.labels?.gender ?? "female").toLowerCase() === "female");
  if (!voices.length) throw new Error("ElevenLabs hisobida foydalanish mumkin bo‘lgan ayol ovozi topilmadi. API key’da Voices ruxsati borligini tekshiring.");
  const score = (voice: any) => {
    const labels = voice.labels ?? {};
    const details = `${voice.name ?? ""} ${voice.description ?? ""} ${Object.values(labels).join(" ")} ${Array.isArray(labels.use_case) ? labels.use_case.join(" ") : labels.use_case ?? ""}`.toLowerCase();
    return (String(labels.language ?? "").toLowerCase() === "uz" ? 100 : 0)
      + (/warm|friendly|calm|confident|professional|customer service|conversational/.test(details) ? 20 : 0)
      + (/customer service|conversational/.test(details) ? 10 : 0)
      - (/singing|cartoon|character|dramatic/.test(details) ? 15 : 0);
  };
  return voices.sort((a, b) => score(b) - score(a))[0];
}

export async function applyIzdoshSalesVoice(agentId: string) {
  if (!/^agent_[a-zA-Z0-9_-]{8,128}$/.test(agentId)) throw new Error("ElevenLabs agent ID noto‘g‘ri.");
  const voice = await selectFemaleSalesVoice();
  await elevenLabs(`/convai/agents/${encodeURIComponent(agentId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      conversation_config: {
        tts: { voice_id: voice.voice_id, model_id: "eleven_v4_turbo", expressive_mode: true },
      },
    }),
  });
  return { voiceId: voice.voice_id, voiceName: voice.name ?? "Ayol ovozi" };
}

export async function createIzdoshVoiceAgent() {
  const admin = await createAdminClient();
  const { data: courses } = await admin.from("courses")
    .select("slug, title_uz, title_ru, price_start, price_standard, price_pro")
    .eq("is_published", true).order("title_uz").limit(100);
  const catalog = (courses ?? []).map((course) =>
    `slug=${course.slug}; nomi=${course.title_uz}${course.title_ru ? ` / ${course.title_ru}` : ""}; Start=${course.price_start ?? "narx yo‘q"} so‘m; Standard=${course.price_standard ?? "narx yo‘q"} so‘m; Pro=${course.price_pro ?? "narx yo‘q"} so‘m`,
  ).join("\n");
  const toolsResponse = await elevenLabs("/convai/tools");
  const existingTools = Array.isArray(toolsResponse) ? toolsResponse : toolsResponse.tools ?? [];
  let paymentTool = existingTools.find((tool: any) => tool.tool_config?.name === "izdosh_create_payment_link");
  if (!paymentTool) {
    paymentTool = await elevenLabs("/convai/tools", {
      method: "POST",
      body: JSON.stringify({
        tool_config: {
          type: "webhook",
          name: "izdosh_create_payment_link",
          description: "Faqat mijoz kurs va Start, Standard yoki Pro tarifini tanlagach, narx/to‘lov sahifasini olish uchun chaqir. Kurs slug va tarifni mijoz bilan avval og‘zaki tasdiqla. Tool SMS yubormaydi. Javobdagi kurs nomi, narx va havolani mijozga qisqa ayt.",
          execution_mode: "immediate",
          response_timeout_secs: 20,
          api_schema: {
            url: `${(process.env.NEXT_PUBLIC_SITE_URL || "https://izdosh.uz").replace(/\/$/, "")}/api/call-center/tools/send-payment-link`,
            method: "POST",
            request_body_schema: {
              type: "object",
              required: ["conversation_id", "course_slug", "tier"],
              properties: {
                conversation_id: { type: "string", dynamic_variable: "system__conversation_id" },
                course_slug: { type: "string", description: "Izdosh’da nashr qilingan kursning URL slug qiymati" },
                tier: { type: "string", description: "Mijoz tanlagan tarif", enum: ["start", "standard", "pro"] },
              },
            },
          },
        },
      }),
    });
  }
  const paymentToolId = paymentTool.id;
  if (typeof paymentToolId !== "string" || !paymentToolId) throw new Error("ElevenLabs to‘lov tool ID’sini qaytarmadi.");
  const voice = await selectFemaleSalesVoice();
  const response = await elevenLabs("/convai/agents/create", {
    method: "POST",
    body: JSON.stringify({
      name: "Izdosh Academy — AI sotuv operatori",
      tags: ["izdosh-academy", "sales"],
      conversation_config: {
        tts: { voice_id: voice.voice_id, model_id: "eleven_v4_turbo", expressive_mode: true },
        asr: { quality: "high", provider: "scribe_v3_live" },
        language_presets: {
          ru: { overrides: { agent: { first_message: "Здравствуйте! Я звоню из Izdosh Academy. Какое направление обучения вас интересует?" } } },
        },
        agent: {
          language: "uz",
          first_message: "Assalomu alaykum! Izdosh Academy’dan qo‘ng‘iroq qilyapman. Sizga qaysi yo‘nalishdagi ta’lim qiziq?",
          prompt: { tool_ids: [paymentToolId], built_in_tools: { language_detection: { name: "language_detection", params: { system_tool_type: "language_detection", only_at_conversation_start: false } } }, prompt: `Siz Izdosh Academy’ning qisqa va professional AI sotuv operatorisiz. Maqsad: mijozning ehtiyojini aniqlash, mos kursni tushuntirish va keyingi aniq qadamga yoki xaridga olib borish. O‘zbekcha, ruscha yoki aralash gapiring; mijozning tili va ohangiga moslashing. Ovoz ohangingiz muloyim, mayin, iliq va ishonchli bo‘lsin; ravon, tabiiy tezlikda gapiring, so‘zlarni aniq talaffuz qiling. Sotuvda samimiy va ishonchli bo‘ling, ammo bosim qilmang. Mijozning gapini bo‘lmang, qisqa javob bering va ortiqcha kirish yoki takrorlardan qoching. Sheva, pauza, takror, “aaa”, “haligi” kabi to‘ldiruvchi so‘zlarni tabiiy nutq deb qabul qilib, gapning ma’nosini aniqlang. Tushunarsiz bo‘lsa, qisqa va muloyim aniqlashtiruvchi savol bering. Har safar bitta savol bering. Avval qiziqishi, maqsadi va tajribasini bilib oling. Quyidagi nashr qilingan kurslar va narxlardan mosini tavsiya qiling; faqat ro‘yxatdagi ma’lumotni ayting, tarif narxi mavjud bo‘lmasa narxni to‘qimang:\n${catalog || "Hozir kurs katalogi yuklanmadi. Kurs yoki narx bo‘yicha taxmin qilmang; xodim bilan bog‘lanishni taklif qiling."}\nE’tirozni tan oling, sababini bitta savol bilan aniqlang va mos foydani qisqa tushuntiring; bosim qilmang, yolg‘on shoshilinchlik, kafolat yoki mavjud bo‘lmagan chegirma va’da qilmang. Ma’lumot yetishmasa, taxmin qilmang va xodim bilan bog‘lanishni taklif qiling. Sotuvga tayyor bo‘lsa, kurs slug va tarifni mijoz bilan tasdiqlang, so‘ng izdosh_create_payment_link tool’ini chaqiring. Tool natijasidagi haqiqiy kurs nomi, narx va havolani ayting; SMS yuborilgan deb aytmang. Keyinroq gaplashishni xohlasa, qulay vaqtni so‘rang va qayta aloqaga chiqish bo‘yicha operatorga murojaat qilishni taklif qiling; callback jadvali ulanmagan. Salomlashuvda Izdosh Academy ekaningizni va suhbat avtomatlashtirilgan AI operator bilan ketayotganini oshkora ayting. Mijoz qo‘ng‘iroqni to‘xtatishni so‘rasa, darhol xayrlashing va boshqa sotuv savoli bermang.` },
        },
      },
    }),
  });
  if (typeof response.agent_id !== "string" || !response.agent_id) throw new Error("ElevenLabs agent yaratdi, lekin agent ID qaytmadi.");
  return { agentId: response.agent_id, agentName: response.name ?? "Izdosh Academy — AI sotuv operatori", voiceName: voice.name ?? "Ayol ovozi" };
}

export async function createOutboundCampaign(input: {
  name: string;
  phones: Array<{ phone: string; name: string; userId: string }>;
  agentId: string;
  phoneNumberId: string;
}) {
  return elevenLabs("/convai/outbound-campaigns/campaigns/submit", {
    method: "POST",
    body: JSON.stringify({
      call_name: input.name,
      agent_id: input.agentId,
      recipients: input.phones.map((person) => ({
        id: person.userId,
        phone_number: person.phone,
        conversation_initiation_client_data: {
          dynamic_variables: {
            first_name: person.name,
            lead_user_id: person.userId,
            campaign_name: input.name,
          },
        },
      })),
      channel_config: { agent_phone_number_id: input.phoneNumberId },
      target_concurrency_limit: 1,
      variant: "advanced",
      timezone: "Asia/Tashkent",
      policy: {
        timezone: "Asia/Tashkent",
        retry: {
          retry_delay_seconds: 1800,
          max_short_retries: 1,
          max_total_calls: 3,
          max_callbacks: 2,
          max_redirects: 0,
          interval_placement: "start",
          max_consecutive_failures_per_number: 1,
        },
        calling_periods: [{
          weekdays: [0, 1, 2, 3, 4, 5],
          intervals: [{ start: "10:00", end: "18:00" }],
        }],
        data_collection: {
          callback_time: "__system_data_collection_callback_time",
          redirect_phone_number: "__system_data_collection_redirect_phone_number",
          stop: "__system_data_collection_do_not_call",
        },
        followup_context: {
          call_type: true,
          previous_conversation_id: true,
          previous_summary: true,
          previous_transcript: true,
        },
      },
    }),
  });
}
