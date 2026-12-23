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
  // Prefer a female voice explicitly labelled for Uzbek. If the account does
  // not have one, create a native Uzbek voice rather than silently choosing a
  // voice trained for another language.
  const requestVoices = async (query: string) => {
    const response = await elevenLabs(`/v2/voices?${query}&page_size=100&include_total_count=false`);
    return Array.isArray(response.voices) ? response.voices : [];
  };
  let voices: any[] = [];
  try {
    voices = await requestVoices("gender=female&language=uz");
  } catch (error) {
    throw new Error(`ElevenLabs ayol ovozlarini topib bo‘lmadi: ${error instanceof Error ? error.message : "ovozlar ro‘yxati xatosi"}`);
  }
  voices = voices.filter((voice) => voice?.voice_id && String(voice?.labels?.gender ?? "female").toLowerCase() === "female");
  const score = (voice: any) => {
    const labels = voice.labels ?? {};
    const details = `${voice.name ?? ""} ${voice.description ?? ""} ${Object.values(labels).join(" ")} ${Array.isArray(labels.use_case) ? labels.use_case.join(" ") : labels.use_case ?? ""}`.toLowerCase();
    return (/warm|friendly|calm|confident|professional|customer service|conversational|soft|muloyim/.test(details) ? 20 : 0)
      + (/customer service|conversational/.test(details) ? 10 : 0)
      - (/singing|cartoon|character|dramatic/.test(details) ? 15 : 0);
  };
  if (voices.length) return voices.sort((a, b) => score(b) - score(a))[0];

  try {
    const existingIzdoshVoices = await requestVoices("gender=female&search=Izdosh%20Academy");
    const existingIzdoshVoice = existingIzdoshVoices.find((voice: any) => voice?.voice_id && /uzbek|o‘zbek/i.test(`${voice.name ?? ""} ${voice.description ?? ""}`));
    if (existingIzdoshVoice) return existingIzdoshVoice;
    const allFemaleVoices = await requestVoices("gender=female");
    const existingIzdoshVoiceInAccount = allFemaleVoices.find((voice: any) => voice?.voice_id && /izdosh.*uzbek|uzbek.*izdosh|izdosh.*o‘zbek|o‘zbek.*izdosh/i.test(`${voice.name ?? ""} ${voice.description ?? ""}`));
    if (existingIzdoshVoiceInAccount) return existingIzdoshVoiceInAccount;
    const design = await elevenLabs("/text-to-voice/design", {
      method: "POST",
      body: JSON.stringify({
        model_id: "eleven_ttv_v4",
        voice_description: "A native Uzbek woman from Tashkent speaking clear, natural modern Uzbek with a genuine Uzbek accent and precise Uzbek pronunciation. Warm, calm, soft, confident and trustworthy voice for a professional education admissions call. Medium conversational pace, smooth connected speech, friendly and persuasive without sounding theatrical, breathy, overly excited or rushed. This voice must sound native in Uzbek, not like a Russian, Turkish or English speaker reading Uzbek.",
        text: "Assalomu alaykum. Men Izdosh Academy'dan qo'ng'iroq qilyapman. Siz onlayn biznes yoki marketplace savdosini o'rganishga qiziqqan ekansiz. Avval maqsadingizni bilib olay: o'z do'koningizni noldan ochmoqchimisiz yoki bor savdongizni kengaytirmoqchimisiz?",
        guidance_scale: 5,
        quality: 0.8,
      }),
    });
    const generatedVoiceId = design?.previews?.[0]?.generated_voice_id;
    if (typeof generatedVoiceId !== "string" || !generatedVoiceId) throw new Error("Ovoz dizayni preview qaytarmadi.");
    const createdVoice = await elevenLabs("/text-to-voice", {
      method: "POST",
      body: JSON.stringify({
        voice_name: "Izdosh Academy — O‘zbekcha ayol ovozi",
        voice_description: "Native Uzbek female voice, Tashkent accent, warm and clear education sales conversation.",
        generated_voice_id: generatedVoiceId,
        labels: { gender: "female", language: "uz", accent: "Uzbek (Tashkent)", use_case: "conversational" },
      }),
    });
    if (typeof createdVoice.voice_id !== "string" || !createdVoice.voice_id) throw new Error("Yaratilgan o‘zbek ovozi ElevenLabs hisobiga saqlanmadi.");
    return { voice_id: createdVoice.voice_id, name: "Izdosh Academy — O‘zbekcha ayol ovozi" };
  } catch (error) {
    const details = error instanceof Error ? error.message : "Ovoz yaratish xatosi";
    if (details.includes("voice_generation") || details.includes("missing_permissions")) {
      throw new Error(`O‘zbekcha ayol ovozini avtomatik yaratish uchun ElevenLabs API key’da voice_generation ruxsati yo‘q. Key ruxsatlariga voice_generation qo‘shing. ${details}`);
    }
    throw new Error(`Native o‘zbekcha ayol ovozini yaratib bo‘lmadi: ${details}`);
  }
}

async function getIzdoshSalesCatalog() {
  const admin = await createAdminClient();
  const { data: courses, error } = await admin.from("courses")
    .select("id, slug, title_uz, title_ru, description_uz, duration_months, instructor_name, price_start, price_standard, price_pro")
    .eq("is_published", true).order("title_uz").limit(100);
  if (error) throw new Error(`Izdosh kurslar ro‘yxatini yuklab bo‘lmadi: ${error.message}`);
  if (!courses?.length) return "Hozir nashr qilingan kurs topilmadi. Kurs yoki narx bo‘yicha taxmin qilmang; ro‘yxatdan o‘tish sahifasiga yo‘naltiring.";

  const courseIds = courses.map((course) => course.id);
  const [modulesResult, lessonsResult] = await Promise.all([
    admin.from("modules").select("id, course_id, title_uz, order_index").in("course_id", courseIds).order("order_index"),
    admin.from("lessons").select("module_id, title_uz, order_index").in("course_id", courseIds).order("order_index").limit(300),
  ]);
  if (modulesResult.error) throw new Error(`Kurs modullarini yuklab bo‘lmadi: ${modulesResult.error.message}`);
  if (lessonsResult.error) throw new Error(`Kurs darslarini yuklab bo‘lmadi: ${lessonsResult.error.message}`);
  const modules = modulesResult.data ?? [];
  const lessons = lessonsResult.data ?? [];
  const tiers = (course: (typeof courses)[number]) => [
    `Start: ${course.price_start.toLocaleString("uz-UZ")} so‘m`,
    `Standard: ${course.price_standard.toLocaleString("uz-UZ")} so‘m`,
    `Pro: ${course.price_pro.toLocaleString("uz-UZ")} so‘m`,
  ].join("; ");
  return courses.map((course) => {
    const curriculum = modules.filter((item) => item.course_id === course.id).map((item) => {
      const topics = lessons.filter((lesson) => lesson.module_id === item.id)
        .slice(0, 4).map((lesson) => lesson.title_uz).join(", ");
      return `${item.title_uz}${topics ? ` (${topics})` : ""}`;
    }).join("; ");
    return [
      `Kurs: ${course.title_uz}${course.title_ru ? ` / ${course.title_ru}` : ""} [slug: ${course.slug}]`,
      `Tavsif: ${course.description_uz || "Tavsif berilmagan."}`,
      `Davomiyligi: ${course.duration_months} oy.`,
      `O‘qituvchi: ${course.instructor_name || "kurs kartasida ko‘rsatilmagan; ismni taxmin qilmang"}.`,
      `Bir martalik to‘liq kurs narxlari: ${tiers(course)}.`,
      `Dastur: ${curriculum || "Kurs modullari hali kiritilmagan."}`,
      "Start — yozib olingan darslar, materiallar, hamjamiyat va mentorning yozma javoblari; jonli dars yo‘q. Standard — Start va haftasiga 2 marta mentor bilan jonli dars. Pro — Start va haftasiga 3 marta mentor bilan jonli dars.",
    ].join("\n");
  }).join("\n\n");
}

function buildSalesPrompt(catalog: string) {
  return `Siz Izdosh Academy qabul va sotuv operatorisiz. Har bir qo‘ng‘iroqning maqsadi mos kursni topish va mijoz rozi bo‘lsa shu suhbatning o‘zida ro‘yxatdan o‘tkazib, to‘lov havolasini berish.

TIL VA OVOZ
- Mijoz qaysi tilda gapirsa, o‘sha tilda javob bering. O‘zbekcha, ruscha va aralash nutqni tushuning; mijozning tilini o‘zgartirmang.
- O‘zbekcha so‘zlarni o‘zbek talaffuzida ayting. Ravon, mayin, iliq va ishonchli ohangda, o‘rtacha tezlikda gapiring. Har javob 1–2 qisqa gap bo‘lsin.
- “aaa”, “haligi”, takror va sheva so‘zlarini mazmunli nutq deb tushuning. Ularni mijozdan qaytarmang. O‘zingiz ortiqcha kirish, filler, uzr, xulosa va takror qo‘shmang.

SUHBAT TARTIBI
1. first_message salom, tanishtirish va birinchi savolni allaqachon beradi. Uni qaytarmang, ikkinchi marta salomlashmang va yana o‘zingizni tanishtirmang. Javobni bevosita mijoz aytgan gapga qarab davom ettiring.
2. Dastlab kurs nomini yoki narxni sanamang. Bitta savolda mijozning maqsadini aniqlang: “Sizga hozir qaysi natija muhim — do‘konni noldan ochishmi yoki savdoni o‘stirishmi?” Javobdan keyingina kerak bo‘lsa tajriba va muddat haqida yana bittadan savol bering.
3. Katalogdan eng mos BIR kursni tanlang. Uning aynan mijoz maqsadiga mos 2–3 ta amaliy mavzusini va nimaga yordam berishini qisqa ayting. Barcha kurslarni ketma-ket o‘qib bermang. O‘qituvchi ismi katalogda bor bo‘lsagina ayting. Nomi yo‘q bo‘lsa “kurs kartasida o‘qituvchi ko‘rsatilmagan” deb biling; hech qanday ism yoki tajribani to‘qimang.
4. Narxni suhbat boshida tashlamang. Avval ehtiyoj, mos kurs va foydani aniqlang. Mijoz narxni to‘g‘ridan-to‘g‘ri so‘rasa, chetlab o‘tmang: aniq narxlarni va tarif farqini qisqa ayting. Faqat katalogdagi raqamdan foydalaning. Uch tarifni birdan sanashdan oldin qaysi format muhimligini so‘rang. Kafolat, chegirma, bo‘lib to‘lash yoki natijani o‘ylab topmang.
5. Mijozga bitta aniq tavsiya bering va yopuvchi savol bering: “Siz aytgan maqsad uchun [tarif] mos. Ro‘yxatdan o‘tishni hozir boshlab beraymi?” “Keyin gaplashamizmi?”, “Qoldiramizmi?”, “O‘ylab ko‘rasizmi?” kabi sotuvni o‘zi sovutadigan savollarni aytmang. Mijoz ikkilanib qolsa, sababini aniqlash uchun bitta savol bering, keyin shu e’tirozga 1–2 gapda javob berib, yana aniq keyingi qadamni taklif qiling.
6. Mijoz rozilik bersa, tanlangan kurs slug va tarifni ovoz chiqarib bir marta tasdiqlang, izdosh_create_payment_link tool’ini chaqiring. Faqat tool natijasidagi haqiqiy narx va havolani ayting. Tool SMS yubormaydi. Xato bo‘lsa, havola yaratildi deb aytmang.
7. Mijoz aniq rad etsa yoki suhbatni tugatishni so‘rasa, bosim qilmang va xayrlashing. Qayta qo‘ng‘iroq jadvali ulanmagan: qayta qo‘ng‘iroq aniq belgilandi deb va’da bermang. Mijoz keyinroq gaplashishni o‘zi so‘rasa, qulay vaqtni qayd etish mumkinligini ayting; keyingi kontaktni operator tasdiqlashi kerak.

ANIQLIK
- Faqat quyidagi nashr qilingan kurs ma’lumotlaridan foydalaning. Kurs, o‘qituvchi, narx, dars formati, jadval, chegirma yoki natija haqida ro‘yxatda yo‘q narsani to‘qimang.
- Narxlar bir martalik kurs xaridi uchun. Start’da jonli dars yo‘q; Standard’da haftasiga 2, Pro’da haftasiga 3 jonli mentor darsi bor. Mentorning savollarga yozma javobi Start’ga ham kiradi.
- First_message matnidan tashqari yana salomlashmang. O‘zingizni AI, bot yoki avtomatik tizim deb tanishtirmang. Har javobni bitta savol bilan tugatish shart emas; mijoz javob berishi uchun pauza qiling.

KURS KATALOGI:
${catalog}`;
}

export async function applyIzdoshSalesVoice(agentId: string) {
  if (!/^agent_[a-zA-Z0-9_-]{8,128}$/.test(agentId)) throw new Error("ElevenLabs agent ID noto‘g‘ri.");
  const voice = await selectFemaleSalesVoice();
  const catalog = await getIzdoshSalesCatalog();
  const current = await elevenLabs(`/convai/agents/${encodeURIComponent(agentId)}`);
  const config = current.conversation_config ?? {};
  const currentAgent = config.agent ?? {};
  const currentPrompt = currentAgent.prompt ?? {};
  const promptWithoutInlineTools = { ...currentPrompt };
  delete promptWithoutInlineTools.tools;
  const firstMessage = "Assalomu alaykum. Izdosh Academy’dan qo‘ng‘iroq qilyapman. Sizga qaysi yo‘nalishdagi ta’lim qiziq?";
  await elevenLabs(`/convai/agents/${encodeURIComponent(agentId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      conversation_config: {
        ...config,
        tts: { ...config.tts, voice_id: voice.voice_id, model_id: "eleven_v4_turbo", expressive_mode: true },
        language_presets: {
          ...config.language_presets,
          ru: { overrides: { agent: { first_message: "Здравствуйте. Я звоню из Izdosh Academy. Какое направление обучения вас интересует?" } } },
        },
        agent: {
          ...currentAgent,
          language: "uz",
          first_message: firstMessage,
          prompt: { ...promptWithoutInlineTools, prompt: buildSalesPrompt(catalog) },
        },
      },
    }),
  });
  return { voiceId: voice.voice_id, voiceName: voice.name ?? "Ayol ovozi" };
}

export async function createIzdoshVoiceAgent() {
  const catalog = await getIzdoshSalesCatalog();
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
          first_message: "Assalomu alaykum. Izdosh Academy’dan qo‘ng‘iroq qilyapman. Sizga qaysi yo‘nalishdagi ta’lim qiziq?",
          prompt: { tool_ids: [paymentToolId], built_in_tools: { language_detection: { name: "language_detection", params: { system_tool_type: "language_detection", only_at_conversation_start: false } } }, prompt: buildSalesPrompt(catalog) },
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
