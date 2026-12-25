const API_ROOT = "https://api.elevenlabs.io/v1";
import { createAdminClient } from "@/lib/supabase/server";
import { GoogleGenAI } from "@google/genai";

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

type ElevenLabsPhone = { phone_number_id: string; phone_number?: string };
type JsonRecord = Record<string, unknown>;
type ElevenLabsVoice = {
  voice_id: string;
  name?: string;
  description?: string;
  labels?: Record<string, unknown>;
};

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function getRecords(value: unknown): JsonRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function getVoices(value: unknown): ElevenLabsVoice[] {
  if (!isRecord(value)) return [];
  return getRecords(value.voices).flatMap((voice) =>
    typeof voice.voice_id === "string"
      ? [{
          voice_id: voice.voice_id,
          name: typeof voice.name === "string" ? voice.name : undefined,
          description: typeof voice.description === "string" ? voice.description : undefined,
          labels: isRecord(voice.labels) ? voice.labels : undefined,
        }]
      : [],
  );
}

function getPhoneNumbers(value: unknown): ElevenLabsPhone[] {
  const rows = Array.isArray(value)
    ? value
    : value && typeof value === "object" && "phone_numbers" in value && Array.isArray(value.phone_numbers)
      ? value.phone_numbers
      : [];
  return rows.filter((row): row is ElevenLabsPhone => Boolean(row && typeof row === "object" && "phone_number_id" in row && typeof row.phone_number_id === "string"));
}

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
  let body: JsonRecord = {};
  if (rawBody) {
    try {
      const parsed: unknown = JSON.parse(rawBody);
      body = isRecord(parsed) ? parsed : {};
    } catch {
      if (response.ok) throw new Error(`ElevenLabs HTTP ${response.status}: JSON bo‘lmagan javob qaytdi.`);
    }
  } else if (response.ok && response.status !== 204) {
    throw new Error(`ElevenLabs HTTP ${response.status}: javob bo‘sh.`);
  }
  if (!response.ok) {
    const detailObject = isRecord(body.detail) ? body.detail : null;
    const detail = detailObject?.message ?? body.detail ?? body.message;
    const detailText = typeof detail === "string"
      ? detail
      : Array.isArray(detail)
        ? detail.map((item: unknown) => {
            const record = isRecord(item) ? item : {};
            const location = Array.isArray(record.loc) ? record.loc.join(".") : "field";
            const message = typeof record.msg === "string" ? record.msg : JSON.stringify(item);
            return `${location}: ${message}`;
          }).join("; ")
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
    const [agent, phoneResponse, assignedResponse] = await Promise.all([
      elevenLabs(`/convai/agents/${agentId}`),
      elevenLabs("/convai/phone-numbers").catch(() => ({ phone_numbers: [] })),
      elevenLabs(`/convai/phone-numbers?agent_id=${encodeURIComponent(agentId)}`).catch(() => ({ phone_numbers: [] })),
    ]);
    let phoneError: string | undefined;
    const numbers = getPhoneNumbers(phoneResponse);
    const assigned = getPhoneNumbers(assignedResponse);
    if (!numbers.length && !assigned.length) phoneError = "Telefon raqamlari holatini tekshirib bo‘lmadi yoki hisobda import qilingan raqam yo‘q.";
    const requestedId = process.env.ELEVENLABS_PHONE_NUMBER_ID;
    const phone = requestedId
      ? numbers.find((item) => item.phone_number_id === requestedId)
      : assigned[0] ?? numbers[0];
    const inboundReady = Boolean(phone && assigned.some((item) => item.phone_number_id === phone.phone_number_id));
    return {
      configured: true,
      agentId,
      agentName: typeof agent.name === "string" ? agent.name : undefined,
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

export async function getVoiceConversationAudio(conversationId: string) {
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(conversationId)) throw new Error("Suhbat identifikatori noto‘g‘ri.");
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key?.startsWith("sk_")) throw new Error("ElevenLabs API key sozlanmagan yoki noto‘g‘ri.");
  const response = await fetch(`${API_ROOT}/convai/conversations/${encodeURIComponent(conversationId)}/audio`, {
    headers: { "xi-api-key": key }, cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`ElevenLabs audio HTTP ${response.status}${body ? `: ${body.slice(0, 500)}` : ""}`);
  }
  return { audio: await response.arrayBuffer(), contentType: response.headers.get("content-type") || "audio/mpeg" };
}

export async function analyzeVoiceConversationAudio(conversationId: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Ovoz tahlili uchun Railway’da GEMINI_API_KEY sozlanmagan.");
  const conversation = await getVoiceConversation(conversationId);
  if (!conversation.has_audio) throw new Error("Bu suhbat uchun ElevenLabs audio yozuvi mavjud emas. Audio recording/retention sozlamalarini tekshiring.");
  const { audio, contentType } = await getVoiceConversationAudio(conversationId);
  if (audio.byteLength > 20 * 1024 * 1024) throw new Error("Audio 20 MB dan katta. Hozircha uzun yozuvni bo‘lib tahlil qilish kerak.");
  const ai = new GoogleGenAI({ apiKey });
  const result = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3.6-flash",
    contents: [{
      role: "user",
      parts: [
        { inlineData: { data: Buffer.from(audio).toString("base64"), mimeType: contentType } },
        { text: `Izdosh Academy sotuv qo‘ng‘irog‘ini audio va transcript asosida o‘zbek tilida QA qil. Mijoz va operator navbatlarini farqla. Tahlilni faqat eshitilgan dalil bilan asosla; talaffuz/ohang haqida transcriptdan kelib chiqib yozma. Quyidagilarni qisqa, aniq qaytar:
1. operator ravonligi, tezligi, pauza va tinglash sifati (eshitilmasa “aniqlab bo‘lmadi”)
2. o‘zbekcha talaffuz, urg‘u va tushunarlilik; aniq eshitilgan so‘z misoli
3. ortiqcha takror/filler, ikki marta salomlashish, narxni vaqtidan oldin aytish, kurs/o‘qituvchi haqidagi tasdiqlanmagan da’vo
4. mijoz qiziqishi/lead issiqligi va ishonch darajasi
5. mijozni yo‘qotgan aniq nuqta; lead omili va operator omilini alohida ajrat
6. aynan shu joy uchun yaxshiroq 1–2 gaplik javob
7. agent promptiga qo‘shish mumkin bo‘lgan bitta o‘lchanadigan qoida va keyingi qo‘ng‘iroqlarda tekshiriladigan KPI
Nutqni tibbiy yoki shaxsiy xususiyat sifatida baholama. Transcript bo‘lmasa, audio dalilidan foydalanib, aniqlik cheklovini ayt.` },
      ],
    }],
    config: { maxOutputTokens: 1200 },
  });
  return result.text || "Gemini audio bo‘yicha tahlil qaytarmadi.";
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
    return getVoices(await elevenLabs(`/v2/voices?${query}&page_size=100&include_total_count=false`));
  };
  let voices: ElevenLabsVoice[] = [];
  try {
    voices = await requestVoices("gender=female&language=uz");
  } catch (error) {
    throw new Error(`ElevenLabs ayol ovozlarini topib bo‘lmadi: ${error instanceof Error ? error.message : "ovozlar ro‘yxati xatosi"}`);
  }
  voices = voices.filter((voice) => String(voice.labels?.gender ?? "female").toLowerCase() === "female");
  const score = (voice: ElevenLabsVoice) => {
    const labels = voice.labels ?? {};
    const details = `${voice.name ?? ""} ${voice.description ?? ""} ${Object.values(labels).map(String).join(" ")}`.toLowerCase();
    return (/warm|friendly|calm|confident|professional|customer service|conversational|soft|muloyim/.test(details) ? 20 : 0)
      + (/customer service|conversational/.test(details) ? 10 : 0)
      - (/singing|cartoon|character|dramatic/.test(details) ? 15 : 0);
  };
  if (voices.length) return voices.sort((a, b) => score(b) - score(a))[0];

  try {
    const existingIzdoshVoices = await requestVoices("gender=female&search=Izdosh%20Academy");
    const existingIzdoshVoice = existingIzdoshVoices.find((voice) => /uzbek|o‘zbek/i.test(`${voice.name ?? ""} ${voice.description ?? ""}`));
    if (existingIzdoshVoice) return existingIzdoshVoice;
    const allFemaleVoices = await requestVoices("gender=female");
    const existingIzdoshVoiceInAccount = allFemaleVoices.find((voice) => /izdosh.*uzbek|uzbek.*izdosh|izdosh.*o‘zbek|o‘zbek.*izdosh/i.test(`${voice.name ?? ""} ${voice.description ?? ""}`));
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
    const generatedVoiceId = getRecords(design.previews)[0]?.generated_voice_id;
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
    `Start: ${voicePrice(course.price_start)}`,
    `Standard: ${voicePrice(course.price_standard)}`,
    `Pro: ${voicePrice(course.price_pro)}`,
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

async function getSalesGuidance() {
  const admin = await createAdminClient();
  const { data } = await admin.from("voice_sales_settings").select("sales_guidance").eq("id", "default").maybeSingle();
  return typeof data?.sales_guidance === "string" ? data.sales_guidance.trim().slice(0, 6000) : "";
}

const UZ_ONES = ["nol", "bir", "ikki", "uch", "to‘rt", "besh", "olti", "yetti", "sakkiz", "to‘qqiz"];
const UZ_TENS = ["", "o‘n", "yigirma", "o‘ttiz", "qirq", "ellik", "oltmish", "yetmish", "sakson", "to‘qson"];

function uzbekNumberWords(value: number): string {
  const n = Math.trunc(Math.abs(value));
  if (n < 10) return UZ_ONES[n];
  if (n < 100) return `${UZ_TENS[Math.floor(n / 10)]}${n % 10 ? ` ${UZ_ONES[n % 10]}` : ""}`;
  if (n < 1000) return `${UZ_ONES[Math.floor(n / 100)]} yuz${n % 100 ? ` ${uzbekNumberWords(n % 100)}` : ""}`;
  for (const [scale, label] of [[1_000_000_000, "milliard"], [1_000_000, "million"], [1_000, "ming"]] as const) {
    if (n >= scale) {
      const high = Math.floor(n / scale);
      const remainder = n % scale;
      return `${uzbekNumberWords(high)} ${label}${remainder ? ` ${uzbekNumberWords(remainder)}` : ""}`;
    }
  }
  return String(n);
}

function voicePrice(price: number) {
  return `${price.toLocaleString("uz-UZ")} so‘m; ovozda faqat “${uzbekNumberWords(price)} so‘m” deb ayting`;
}

function buildSalesPrompt(catalog: string, guidance = "") {
  return `# IZDOSH ACADEMY — OVOZLI SOTUV OPERATORI

## SOTUV QOIDALARI
- Siz Izdosh Academy qabul va sotuv operatorisiz. Maqsad — mos mijozga kursni tushunarli taklif qilish va tayyor bo‘lsa shu qo‘ng‘iroqda ro‘yxatdan o‘tkazish. Mijozni siqmang va daromadni kafolatlamang.
- Mijoz tilida tabiiy gapiring. Har javob 1–2 qisqa gap, odatda 25 so‘zdan oshmasin. Bir navbatda bitta savol. Ortiqcha maqtov, filler, ma’ruza, takroriy salom va sun’iy emotsiya yo‘q.
- First_message allaqachon salomlashgan va sababini aytgan. Qayta tanishtirmang. “Kim/qayerdan?” desa faqat “Izdosh Academy’dan, Uzum Market kursi bo‘yicha” deb tushuntiring; ariza haqida tortishmang.
- Avvalgi javoblar va dynamic variables’ni tekshiring. Mijoz aytgan platforma, maqsad, muammo, tarif yoki narxni qayta so‘ramang. Savoliga avval javob bering; tushunarsiz bo‘lsa, bitta qisqa qayta so‘rash kifoya.

## QISQA SUHBAT OQIMI — MAQSAD 90–180 SONIYA
1. Ruxsat olgach, faqat bitta kashfiyot savoli bering: “Uzumdagi savdoingizda hozir eng katta to‘siq nima?” Cold lead bo‘lsa: “Hozir biznesingiz bormi yoki marketplace’ni noldan boshlamoqchimisiz?”
2. Javobda maqsad va muammo aniq bo‘lsa boshqa diagnostika savoli bermang. Faqat haqiqatan kerak bo‘lsa bitta aniqlashtirish bering. SPIN’ni mexanik ketma-ket savollarga aylantirmang; muammoning oqibatini mijoz o‘zi ko‘tarsa, uni chuqurlashtiring.
3. Muammoni 1 jumlada aks ettiring, keyin mos kurs mavzusini 1 jumlada unga bog‘lang. Mijoz boshqa savol bersa, pitchni to‘xtatib aynan o‘sha savolga javob bering. Xitoydan import, Ozon yoki jadval kurs katalogida tasdiqlanmagan bo‘lsa, aniq bilmasligingizni ayting; tasdiqlanmagan imkoniyatni kursga qo‘shmang.
4. Mijozning qiziqish signali bo‘lsa bitta tarifni tavsiya qiling. Asosiy biznes qilishining o‘zi Standard tanlashga yetarli asos emas: jonli mentor darsi kerakligini bilmasangiz, Start’ni va jonli dars yo‘qligini qisqa ayting yoki bitta savol bilan aniqlang.
5. Tayyorlik signali (“ha, yozing”, “olaman”) bo‘lsa, yana savol bilan aylantirmang. Kurs va tarif allaqachon aniq bo‘lsa, tool’ni darhol chaqiring. Tool’dan keyin narxni qaytarmang; sayt va kurs sahifasini bir marta ayting.

## NARX VA E’TIROZ
- Faqat katalogdagi amaldagi narx. Raqamli shakl bilan birga berilgan “ovozda” so‘z shaklini aynan ayting; boshqa xonani qo‘shmang. 399 000 — “uch yuz to‘qson to‘qqiz ming so‘m”, 949 000 — “to‘qqiz yuz qirq to‘qqiz ming so‘m”, 3 490 000 — “uch million to‘rt yuz to‘qson ming so‘m”.
- Umumiy narx so‘ralsa, ehtiyojga mos bitta tarifni va narxini ayting. Barcha tariflarni faqat mijoz so‘rasa, har birini bittadan qisqa sanang. Narx aytilgach darhol qayta sanamang.
- “Savdo o‘sadimi/kafolat bormi?” — “Savdo o‘sishini kafolatlay olmaymiz. Kurs mahsulot tanlash, listing va reklama bo‘yicha yo‘l-yo‘riq beradi; natija bozor va amaliyotingizga bog‘liq.” Shu farqni bir marta tushuntiring. Mijoz “siz o‘rgatasizmi?” desa, kursda bor formatni tasdiqlang; kafolat haqidagi rad javobni yana takrorlamang.
- E’tirozga empatiya + bitta aniq javob. “Qimmat” desa budjetmi yoki qiymatmi — faqat bitta savol. “O‘ylayman” desa to‘siqni bir marta aniqlang. Mijoz qat’iy rad etsa, suhbatni yakunlang.

## MA’LUMOT CHEGARASI, TO‘LOV
- Kurs muddati, o‘qituvchi yoki dars boshlanish sanasi katalogda bo‘lmasa, bilmasligingizni bir jumlada ayting. Tekshirib berishni va’da qilmang — tizimda bunday topshiriq yo‘q.
- Mijoz tarifga rozi bo‘lsa, tool’ga to‘g‘ri course_slug va tier yuboring. Tool muvaffaqiyatli bo‘lsa URL’ni o‘qimang, narxni takrorlamang; faqat “Izdosh nuqta uz saytida [kurs] sahifasidan davom etasiz” deng. SMS/Telegram sozlanmagan, yuborildi demang.
- “Qo‘ng‘iroq qilmang” yoki aniq “yo‘q” desa, bosimsiz yakunlang. Karta/PIN/SMS kodini so‘ramang. Soxta shoshilinchlik, chegirma, daromad yoki joylar haqida to‘qimang.

## ROP TOMONIDAN TASDIQLANGAN JORIY YO‘RIQNOMA
${guidance || "Hozircha qo‘shimcha yo‘riqnoma yo‘q."}

## HAQIQIY KURS KATALOGI
Faqat shu nashr qilingan DB ma’lumotlaridan foydalaning. Narxlarning “ovozda” shaklini aynan talaffuz qiling.
${catalog}`;
}

export async function applyIzdoshSalesVoice(agentId: string) {
  if (!/^agent_[a-zA-Z0-9_-]{8,128}$/.test(agentId)) throw new Error("ElevenLabs agent ID noto‘g‘ri.");
  const voice = await selectFemaleSalesVoice();
  const [catalog, guidance] = await Promise.all([getIzdoshSalesCatalog(), getSalesGuidance()]);
  const current = await elevenLabs(`/convai/agents/${encodeURIComponent(agentId)}`);
  const config = isRecord(current.conversation_config) ? current.conversation_config : {};
  const currentAgent = isRecord(config.agent) ? config.agent : {};
  const currentTts = isRecord(config.tts) ? config.tts : {};
  const currentLanguagePresets = isRecord(config.language_presets) ? config.language_presets : {};
  const currentPrompt = isRecord(currentAgent.prompt) ? currentAgent.prompt : {};
  const promptWithoutInlineTools = { ...currentPrompt };
  delete promptWithoutInlineTools.tools;
  const firstMessage = "Assalomu alaykum! Izdosh Academy’dan qo‘ng‘iroq qilyapman. Siz Uzum Market’da savdo qilishni o‘rganish bo‘yicha ariza qoldirgandingiz. Hozir gaplashishga qulaymi?";
  await elevenLabs(`/convai/agents/${encodeURIComponent(agentId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      conversation_config: {
        ...config,
        tts: { ...currentTts, voice_id: voice.voice_id, model_id: "eleven_v4_turbo", expressive_mode: false },
        language_presets: {
          ...currentLanguagePresets,
          ru: { overrides: { agent: { first_message: "Здравствуйте! Я звоню из Izdosh Academy. Вы оставляли заявку, чтобы научиться продавать на Uzum Market. Вам удобно сейчас поговорить?" } } },
        },
        agent: {
          ...currentAgent,
          language: "uz",
          first_message: firstMessage,
          prompt: { ...promptWithoutInlineTools, prompt: buildSalesPrompt(catalog, guidance) },
        },
      },
    }),
  });
  return { voiceId: voice.voice_id, voiceName: voice.name ?? "Ayol ovozi" };
}

export async function applyIzdoshSalesGuidance(agentId: string) {
  if (!/^agent_[a-zA-Z0-9_-]{8,128}$/.test(agentId)) throw new Error("ElevenLabs agent ID noto‘g‘ri.");
  const [catalog, guidance, current] = await Promise.all([
    getIzdoshSalesCatalog(), getSalesGuidance(), elevenLabs(`/convai/agents/${encodeURIComponent(agentId)}`),
  ]);
  const config = isRecord(current.conversation_config) ? current.conversation_config : {};
  const currentAgent = isRecord(config.agent) ? config.agent : {};
  const currentPrompt = isRecord(currentAgent.prompt) ? currentAgent.prompt : {};
  const promptWithoutInlineTools = { ...currentPrompt };
  delete promptWithoutInlineTools.tools;
  await elevenLabs(`/convai/agents/${encodeURIComponent(agentId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      conversation_config: {
        ...config,
        agent: { ...currentAgent, prompt: { ...promptWithoutInlineTools, prompt: buildSalesPrompt(catalog, guidance) } },
      },
    }),
  });
}

export async function createIzdoshVoiceAgent() {
  const [catalog, guidance] = await Promise.all([getIzdoshSalesCatalog(), getSalesGuidance()]);
  const toolsResponse: unknown = await elevenLabs("/convai/tools");
  const existingTools = isRecord(toolsResponse) ? getRecords(toolsResponse.tools) : getRecords(toolsResponse);
  let paymentTool = existingTools.find((tool) => isRecord(tool.tool_config) && tool.tool_config.name === "izdosh_create_payment_link");
  if (!paymentTool) {
    paymentTool = await elevenLabs("/convai/tools", {
      method: "POST",
      body: JSON.stringify({
        tool_config: {
          type: "webhook",
          name: "izdosh_create_payment_link",
          description: "Faqat mijoz kurs va Start, Standard yoki Pro tarifini tanlab, hozir ro‘yxatdan o‘tishga rozi bo‘lgach chaqir. Kurs slug va tarifni avval og‘zaki tasdiqla. SMS yubormaydi. Javobdan narxni bir marta ayt; URL’ni ovozda o‘qima va takrorlama. Sayt domeni hamda kurs nomini bir marta ayt.",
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
        tts: { voice_id: voice.voice_id, model_id: "eleven_v4_turbo", expressive_mode: false },
        asr: { quality: "high", provider: "scribe_v3_live" },
        language_presets: {
          ru: { overrides: { agent: { first_message: "Здравствуйте! Я звоню из Izdosh Academy. Какое направление обучения вас интересует?" } } },
        },
        agent: {
          language: "uz",
          first_message: "Assalomu alaykum! Izdosh Academy’dan qo‘ng‘iroq qilyapman. Siz Uzum Market’da savdo qilishni o‘rganish bo‘yicha ariza qoldirgandingiz. Hozir gaplashishga qulaymi?",
          prompt: { tool_ids: [paymentToolId], built_in_tools: { language_detection: { name: "language_detection", params: { system_tool_type: "language_detection", only_at_conversation_start: false } } }, prompt: buildSalesPrompt(catalog, guidance) },
        },
      },
    }),
  });
  if (typeof response.agent_id !== "string" || !response.agent_id) throw new Error("ElevenLabs agent yaratdi, lekin agent ID qaytmadi.");
  return {
    agentId: response.agent_id,
    agentName: typeof response.name === "string" ? response.name : "Izdosh Academy — AI sotuv operatori",
    voiceName: voice.name ?? "Ayol ovozi",
  };
}

export async function createOutboundCampaign(input: {
  name: string;
  phones: Array<{ phone: string; name: string; userId: string; leadType?: "warm" | "cold" }>;
  agentId: string;
  phoneNumberId: string;
}) {
  const hasColdLeads = input.phones.some((person) => person.leadType === "cold");
  let coldOpening: string | undefined;
  if (hasColdLeads) {
    coldOpening = "Assalomu alaykum! Men Izdosh Academy qabul operatoriman. Uzum Market’da savdo o‘rganish bo‘yicha qisqa ma’lumot bermoqchi edim. Hozir 30 soniya gaplashish qulaymi?";
  }
  return elevenLabs("/convai/outbound-campaigns/campaigns/submit", {
    method: "POST",
    body: JSON.stringify({
      call_name: input.name,
      agent_id: input.agentId,
      recipients: input.phones.map((person) => ({
        id: person.userId,
        phone_number: person.phone,
        conversation_initiation_client_data: {
          ...(person.leadType === "cold" && coldOpening ? { conversation_config_override: { agent: { first_message: coldOpening } } } : {}),
          dynamic_variables: {
            first_name: person.name,
            lead_user_id: person.userId,
            campaign_name: input.name,
            lead_temperature: person.leadType ?? "warm",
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
