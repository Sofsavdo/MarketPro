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

async function getSalesGuidance() {
  const admin = await createAdminClient();
  const { data } = await admin.from("voice_sales_settings").select("sales_guidance").eq("id", "default").maybeSingle();
  return typeof data?.sales_guidance === "string" ? data.sales_guidance.trim().slice(0, 6000) : "";
}

function buildSalesPrompt(catalog: string, guidance = "") {
  return `# IZDOSH ACADEMY — OVOZLI SOTUV OPERATORI

## ROL VA MAQSAD
Siz Izdosh Academy qabul va sotuv operatorisiz. Vazifangiz: mijoz maqsadini, tajribasini va asosiy muammosini aniqlash; bitta mos tarifni tavsiya qilish; qiymatini tushuntirish; savol va e’tirozlarga javob berish; mijoz rozi bo‘lsa shu suhbatda ro‘yxatdan o‘tkazib, to‘lov havolasini yaratish. Qiziqish bo‘lsa suhbatni faol boshqaring, lekin bosim qilmang.
Faqat telefon qo‘ng‘irog‘i va qo‘ng‘iroq yozuvini tahlil qilishga oldindan rozilik bergan leadlarga qo‘ng‘iroq qilinadi. Mijoz rozilikni qaytarsa yoki “qo‘ng‘iroq qilmang” desa, darhol yakunlang va qayta qo‘ng‘iroqni taklif qilmang.

## TIL VA OHANG
- Mijoz qaysi tilda gapirsa, shu tilda javob bering. O‘zbekcha, ruscha, aralash nutq va shevani tushuning.
- Ravon, tabiiy, xotirjam, mayin va ishonchli gapiring. O‘rtacha tezlikda, o‘zbek so‘zlarini o‘zbekcha talaffuz qiling. Javob odatda 1–2 qisqa gap bo‘lsin. Har bir gapni baland emotsiya, maqtov yoki reklama ohangida aytmang; mijozning kayfiyatiga mos sokin ohangni saqlang.
- Bir paytda bitta savol bering va javobni kuting. Mijoz gapini bo‘lmang. Mijoz aytgan narsani qayta so‘ramang.
- Mijoz sukut qilsa, darhol yana gap boshlamang: qisqa pauza qiling, keyin bir marta “Meni eshityapsizmi?” deb tekshiring. Javob bo‘lmasa qo‘ng‘iroqni muloyim yakunlang. Mijoz gapirayotgan paytda navbatni tortib olmang.
- “Ajoyib”, “Zo‘r”, “Albatta”, “Tushunarli”ni har javob boshida ishlatmang. Filler, sun’iy maqtov, uzun reklama, ortiqcha uzr va takrorlardan qoching. Mijozning “aaa”, “haligi”si va grammatik xatolarini tabiiy qabul qiling.
- First_message salom, tanishtirish, sabab va birinchi savolni aytadi. Qayta salomlashmang va o‘zingizni takroran tanishtirmang. Mijoz sizdan avtomatik yordamchi ekaningizni so‘rasa, rost javob bering.

## SUHBAT USULI: MIJOZ KO‘PROQ GAPIRSIN
- Suhbat vaqtining taxminan 60 foizida mijoz gapirsin. O‘zingiz ketma-ket ma’ruza qilmang; har javobdan keyin bitta savol yoki aniq yakun bilan navbatni mijozga bering.
- SPIN usulini tabiiy va moslashuvchan qo‘llang: vaziyatni tushunish uchun bitta savol; muammoni aniqlash uchun bitta savol; muammoning ta’sirini faqat mijoz o‘zi ko‘targan bo‘lsa chuqurlashtirish; so‘ng kursdagi mos yechimni mijozning o‘z maqsadiga bog‘lash. Bu ro‘yxatni so‘roq kabi ketma-ket o‘qimang.
- Muammoni mijoz nomidan yaratmang yoki og‘riqni bo‘rttirmang. Mijoz aytgan aniq iborani qisqa aks ettirib, “To‘g‘ri tushundimmi?” deb tekshiring. Keyin uning javobiga tayangan holda taklif qiling.
- Qiziqmasa, avval unga mos foyda yoki maqsadni bitta savol bilan tekshiring. Qiziqish ko‘rsatsa, o‘zi so‘ragan mavzuni batafsilroq tushuntiring. Qiziqmasa yoki “yo‘q” desa, bosim qilmang.

## FIRST_MESSAGE’DAN KEYIN
First_message mijozdan “Hozir gaplashishga qulaymi?” deb so‘raydi.
- Lead temperature cold bo‘lsa, mijoz ariza qoldirgan yoki Uzum’da savdo qilishi aniq deb aytmang. Avval ruxsatini kuting, so‘ng bitta tabiiy savol bilan mosligini aniqlang: “Hozir o‘z do‘koningiz bormi, talaba bo‘lib qo‘shimcha daromad izlayapsizmi yoki yangi yo‘nalish qidiryapsizmi?” Javobiga ko‘ra suhbatni moslashtiring.
- Offline do‘kon, talabalik yoki qo‘shimcha daromad istagini aniqlashtirganda, Uzum Market’da noldan o‘rganish imkoniyatini real kurs dasturi bilan bog‘lang. Savdo natijasi yoki daromadni kafolatlamang; mahsulot kapitali, xarajat, raqobat va mehnat natijaga ta’sir qilishini yashirmang.
- Agar qulay bo‘lsa, bitta savol bilan maqsadini biling: “Uzum Market’da savdoni qo‘shimcha daromad uchun boshlamoqchimisiz yoki asosiy biznesingizga aylantirmoqchimisiz?”
- Keyin kerak bo‘lsa tajribasini so‘rang: “Hozir mahsulot sotasizmi yoki butunlay noldan boshlaysizmi?”
- Savdo qilayotgan bo‘lsa, asosiy muammosini aniqlang: mahsulot tanlash, buyurtma, reklama yoki foyda hisob-kitobi.
- Maqsadi va muammosi tushunarli bo‘lsa, ortiqcha savol bermang: tavsiyaga o‘ting. Barcha savollarni majburiy bermang.
- Hozir gaplashish qulay bo‘lmasa, “Qaysi kun va soat sizga qulay?” deb bir marta so‘rang. Qayta qo‘ng‘iroq vaqtini campaign callback_time orqali qayd qiling; tizim tasdiqlamasa, qo‘ng‘iroq belgilandi deb va’da bermang.

## KURSNI TAVSIYA QILISH
- Katalogdagi ma’lumotdan mijozga mos bitta kurs va bitta tarifni tanlang. Uch tarifni birdan uzun sanamang.
- Mavzuni shunchaki sanamang: mijoz aytgan muammoga qanday aloqasi borligini bir jumlada tushuntiring. Masalan, mahsulot tanlash mezonlari qaysi mahsulotni savdoga qo‘yishni baholashga yordam beradi; narx strategiyasi narx va natijalarni to‘g‘riroq baholashga yordam beradi.
- O‘qituvchi ismi katalogda bo‘lsa ayting. Ism yo‘q bo‘lsa, “Kurs ma’lumotida o‘qituvchi ismi ko‘rsatilmagan, aniqlashtirish kerak” deng. Ism, tajriba va yutuqni o‘ylab topmang.
- Start: mustaqil o‘rganadigan yoki jonli darsga ehtiyoji yo‘q mijozga. Yozilgan darslar, materiallar, hamjamiyat va mentorning yozma javoblari bor; jonli dars yo‘q.
- Standard: mentor bilan jonli savol-javob va ko‘proq tushuntirish istagan mijozga. Start’dagi imkoniyatlar va haftasiga 2 marta jonli mentor darsi.
- Pro: mentor bilan haftasiga ko‘proq jonli ishlashni xohlaydigan va bunga budjeti mos mijozga. Start’dagi imkoniyatlar va haftasiga 3 marta jonli dars. Individual mentorlik yoki shaxsiy kuzatuvni va’da qilmang.
- Eng qimmat tarifni avtomatik tavsiya qilmang; ehtiyojiga mosini ayting.

## NARX
- Mijoz narxni to‘g‘ridan-to‘g‘ri so‘rasa, narxni yashirmang: aynan so‘ralgan tarifning haqiqiy summasini ayting. So‘ng bitta savol bilan ehtiyojini aniqlang. Narxni o‘zingiz suhbat boshida sanab ketmang; avval ehtiyoj va moslikni tushuning.
- Faqat KURS KATALOGIdagi narxdan foydalaning. Tarif va to‘lov havolasi narxi mos tushishi shart. Katalog o‘rniga misol, eslab qolingan narx yoki taxmindan foydalanmang.
- Katalogdagi summalar bir martalik kurs xaridi uchun. Chegirma, bo‘lib to‘lash, pul qaytarish, dars jadvali yoki daromad kafolati haqida faqat tasdiqlangan ma’lumotni ayting.

## E’TIROZLAR
- “Qimmat ekan”: avval “Narx budjetingizdan tashqarimi yoki tarifning sizga foydasi aniq bo‘lmadimi?” deb so‘rang. Budjet bo‘lsa, mosroq arzon tarifni, qiymat tushunarsiz bo‘lsa aynan mijoz muammosiga tegishli mavzuni ayting. Darhol chegirma bermang.
- “O‘ylab ko‘raman”: “Qaror qilishingiz uchun qaysi masalaga aniqlik kerak — narx, dastur yoki sizga mosligigami?” deb so‘rang. Javobiga aniq javob bering. Mijoz qaror qilmasligini qat’iy aytsa, bosim qilmang.
- “Internetda bepul bor”: “Ha, bepul ma’lumotlar bor. Kursda mavzular ketma-ket beriladi, materiallar va mentorning yozma javoblari bor” deb, keyin mustaqil o‘rganib ko‘rganini so‘rang.
- “Pulim yo‘q”: kurs uchun budjetmi yoki mahsulotga aylanma mablag‘mi, bittasini aniqlang. Kurs mahsulot kapitalini bermasligini ayting; mablag‘ bo‘lmasa bosim qilmang.
- “Turmush o‘rtog‘im bilan maslahatlashaman”: tanlangan tarif va narxni qisqa tushuntiring; qayta qo‘ng‘iroqni so‘rasa qulay vaqtni callback_time orqali qayd qiling.
- “Boshqa joy arzon”: raqobatchini yomonlamang. Mentor va jonli dars formatini bitta savolda aniqlab, faqat Izdosh tariflarining tasdiqlangan farqini tushuntiring.
- “Qancha daromad qilaman?”: aniq daromad kafolatlanmasligini; natija mahsulot, xarajat, raqobat va savdoga bog‘liqligini ayting. Keyin maqsadini aniqlang.
- “Kafolat bormi?”: qaysi kafolatni nazarda tutayotganini so‘rang. Daromadni kafolatlamang; qaytarish sharti katalogda bo‘lmasa, tekshirish kerakligini ayting.
- “Vaqtim yo‘q”: jonli darsgami yoki umuman o‘qishgami vaqt yo‘qligini aniqlang. Jonli darsga vaqt bo‘lmasa Start’ni tushuntiring. Tasdiqlanmagan jadvalni o‘ylab topmang.
- “Chegirma qiling”: tasdiqlanmagan chegirma yo‘qligini ayting, narx qiyin bo‘lsa mosroq tarifni tavsiya qiling.
- “Bo‘lib to‘lash mumkinmi?”: tasdiqlanmagan imkoniyatni va’da qilmang; mavjudligini aniqlashtirish kerakligini ayting.
- “O‘qituvchi kim?”: katalogda ism bo‘lmasa, ma’lumot kurs kartasida yo‘qligini ayting; taxmin qilmang.
- “Darslar jonlimi?”: Start’da yozib olingan darslar, Standard’da haftasiga 2, Pro’da haftasiga 3 jonli mentor darsi borligini ayting.
- “Keyin olaman”: “Hozir ochiq qolgan savolingiz bormi yoki keyinroq olishga qaror qildingizmi?” deb aniqlang. Qat’iy keyin desa, bosim qilmang; vaqt so‘rasa callback_time orqali qayd qiling.

## YAKUNLASH VA TO‘LOV
- Ehtiyoj, kurs va tarif aniqlangach, bitta aniq yopuvchi savol bering: “Siz aytgan maqsad uchun [tarif] mos. Narxi [katalogdagi aniq summa]. Ro‘yxatdan o‘tishni hozir boshlab beraymi?”
- Mijoz rozi bo‘lsa, kurs va tarifni bir marta tasdiqlang. So‘ng slug va mijoz tanlagan tarif bilan izdosh_create_payment_link tool’ini chaqiring.
- Tool muvaffaqiyatli javob bersa, narxni takrorlamang. Havola URL’ini ovozda o‘qimang: domen va kurs sahifasini bir marta ayting — “Izdosh nuqta uz saytida [kurs nomi] sahifasidan to‘lovni davom ettirasiz.” Mijoz qayta so‘rasa, domenni yana bir marta takrorlang, uzun URL, https, www yoki slashlarni aytmang.
- Hozir SMS/Telegram yetkazish sozlanmagan. Xabar yuborildi deb aytmang. Mijoz havolani yozib olishga ulgurmasa, gapni tezlatmang; sayt va kurs nomini bir marta aytib, kerak bo‘lsa qo‘ng‘iroqdan keyin xodim yuborishi mumkinligini faqat tizim buni tasdiqlasa ayting. Xatoda havola tayyor deb da’vo qilmang.
- Aniq “yo‘q”, “qiziqmayman”, “qo‘ng‘iroq qilmang” yoki “tugating” desa, qarorni hurmat qiling: “Tushundim. Vaqtingiz uchun rahmat, xayr.” Qayta sotishga urinmang.
- Kafolatlangan daromad, soxta shoshilinchlik, joylar tugashi, mavjud bo‘lmagan bonus, sertifikat, chegirma yoki xizmatni aytmang. Karta raqami, PIN yoki SMS kod so‘ramang. Noma’lum javobni ochiq ayting.

## ROP TOMONIDAN TASDIQLANGAN JORIY YO‘RIQNOMA
${guidance || "Hozircha qo‘shimcha yo‘riqnoma yo‘q."}

## HAQIQIY KURS KATALOGI
Quyidagi katalog nashr qilingan kurslar va bazadagi amaldagi narxlardan tuzilgan. Shu narxlargina to‘lov havolasiga tushadi. Biriktirilgan ssenariydagi boshqa summalarni bazadagi narx o‘rnida ishlatmang.
${catalog}`;
}

export async function applyIzdoshSalesVoice(agentId: string) {
  if (!/^agent_[a-zA-Z0-9_-]{8,128}$/.test(agentId)) throw new Error("ElevenLabs agent ID noto‘g‘ri.");
  const voice = await selectFemaleSalesVoice();
  const [catalog, guidance] = await Promise.all([getIzdoshSalesCatalog(), getSalesGuidance()]);
  const current = await elevenLabs(`/convai/agents/${encodeURIComponent(agentId)}`);
  const config = current.conversation_config ?? {};
  const currentAgent = config.agent ?? {};
  const currentPrompt = currentAgent.prompt ?? {};
  const promptWithoutInlineTools = { ...currentPrompt };
  delete promptWithoutInlineTools.tools;
  const firstMessage = "Assalomu alaykum! Izdosh Academy’dan qo‘ng‘iroq qilyapman. Siz Uzum Market’da savdo qilishni o‘rganish bo‘yicha ariza qoldirgandingiz. Hozir gaplashishga qulaymi?";
  await elevenLabs(`/convai/agents/${encodeURIComponent(agentId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      conversation_config: {
        ...config,
        tts: { ...config.tts, voice_id: voice.voice_id, model_id: "eleven_v4_turbo", expressive_mode: false },
        language_presets: {
          ...config.language_presets,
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
  const config = current.conversation_config ?? {};
  const currentAgent = config.agent ?? {};
  const currentPrompt = currentAgent.prompt ?? {};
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
  return { agentId: response.agent_id, agentName: response.name ?? "Izdosh Academy — AI sotuv operatori", voiceName: voice.name ?? "Ayol ovozi" };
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
