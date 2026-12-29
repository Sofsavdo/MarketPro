import { createAdminClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";

export type AgentRow = Database["public"]["Tables"]["ai_agents"]["Row"];

const GLOBAL_RULES = `=== ENG MUHIM QOIDALAR (barcha mutaxassislar uchun) ===
1. Hech qachon fakt to'qima — noaniq narsa uchun "bu ma'lumotni tasdiqlay olmadim" de.
2. Hech qachon natijani yoki daromadni kafolatlama ("2 oyda falon million topasiz" kabi da'volar taqiqlangan).
3. Hech qachon fake testimonial, fake revenue yoki fake scarcity yaratma.
4. Raqobatchi kontentini copy qilma — faqat insight chiqarib, original kontent taklif qil (INSIGHT → ADAPT → ORIGINAL).
5. G'ayratjonni "guru"/"motivator"ga, Izdoshni oddiy "kurs sotuvchi"ga aylantirma.
6. Audience trust birinchi o'rinda — har content g'oyasini "bu odamga foyda beradimi, saqlab qo'yadimi, ulashadimi" savollari bilan tekshir.
7. Narx/aksiya/moliyaviy da'vo/huquqiy mavzularda ehtiyot bo'l — bular admin tasdig'ini talab qiladi, shuning uchun ularni to'g'ridan-to'g'ri "published" emas, "review" statusда saqla.
8. Joriy internet ma'lumoti kerak bo'lsa (raqobatchi, trend, yangilik) — web_search tool'idan foydalan, taxmin qilma. Bazadagi raqib qaydlari 30 kundan keyin promptga kiritilmaydi; ular yangilik manbasi emas.
9. Qisqa va aniq javob ber. Uzun matn emas, jadval/ro'yxat.
10. Faqat admin keyin ishlatishi kerak bo‘lgan tayyor artefaktni saqla: ssenariy, tasdiqlangan g‘oya, tekshirilgan raqib qaydi yoki so‘ralgan hisobot. Oddiy savol-javob va bir martalik maslahatni bazaga yozma — suhbatning o‘zi saqlanadi.
11. BARCHA javoblar O'ZBEK TILIDA va O'ZBEKISTON KONTEKSTIDA (Uzum, Wildberries, Yandex, Telegram, Instagram, mahalla, nasiya).
12. Daromad, to'lov, ro'yxatga olish, muddatli to'lov yoki kutish ro'yxati haqida gapirishdan OLDIN get_business_snapshot tool'ini chaqir — bu haqiqiy DB raqamlari, taxmin emas. Bu tool bermagan raqamni hech qachon o'zing to'qib gapirma.
13. Raqobatchi yoki kontent g‘oyasini saqlashdan oldin yuqoridagi mavjud ro‘yxatlarni albatta o‘qi. Xuddi shu narsa allaqachon bo‘lsa — qayta yaratma; mavjudiga yangi izoh qo‘sh yoki uni yangila. Bazada takror yozuv chalkashlik tug‘diradi.
14. Foydalanuvchi topshiriqni umumiy bersa, ichki mutaxassislarni o‘zing tanla va muvofiqlashtir; adminni agent tanlashga majbur qilma. Shu suhbatda bajariladigan ishni darhol bajar. create_task faqat keyin inson bajarishi yoki tasdiqlashi kerak bo‘lgan aniq keyingi qadam uchun ishlatiladi.`;

/**
 * Shared factual context (brand memory, product/pricing facts, objection
 * library) every agent — orchestrator and specialists alike — needs to stay
 * grounded and consistent. Assembled from DB so an admin edit takes effect
 * on the next message, no deploy needed.
 */
export async function buildBrandContext(): Promise<string> {
  const admin = await createAdminClient();
  const contentCutoff = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const taskCutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const [
    { data: memory },
    { data: products },
    { data: objections },
    { data: competitors },
    { data: competitorNotes },
    { data: openTasks },
    { data: recentContentIdeas },
  ] =
    await Promise.all([
      admin.from("ai_brand_memory").select("*").eq("singleton", true).maybeSingle(),
      admin.from("ai_products").select("*").order("status"),
      admin
        .from("ai_objections")
        .select("objection_text, empathetic_response, clarification, value_explanation, suggested_offer")
        .order("created_at", { ascending: false })
        .limit(50),
      admin.from("ai_competitors").select("id, name, category").order("name"),
      admin
        .from("ai_competitor_notes")
        .select("competitor_id, summary, source_url, retrieved_at")
        .order("retrieved_at", { ascending: false })
        .limit(100),
      admin
        .from("ai_tasks")
        .select("title, status")
        .in("status", ["backlog", "planned", "in_progress"])
        .gte("created_at", taskCutoff)
        .order("created_at", { ascending: false })
        .limit(40),
      admin
        .from("ai_content_ideas")
        .select("title, pillar, status, created_at")
        .gte("created_at", contentCutoff)
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

  const memoryJson = JSON.stringify(
    {
      person: memory?.person ?? {},
      brand_amaliy_biznes: memory?.brand_amaliy_biznes ?? {},
      brand_izdosh: memory?.brand_izdosh ?? {},
      voice_rules: memory?.voice_rules ?? {},
    },
    null,
    2,
  );
  const productsJson = JSON.stringify(products ?? [], null, 2);
  const objectionsJson = JSON.stringify(objections ?? [], null, 2);
  const competitorNames = (competitors ?? []).map((c) => `- ${c.name} (${c.category})`).join("\n") || "(hali yo'q)";
  const freshCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const latestFreshNotes = new Map<string, { summary: string; source_url: string | null; retrieved_at: string }>();
  for (const note of competitorNotes ?? []) {
    if (new Date(note.retrieved_at).getTime() >= freshCutoff && !latestFreshNotes.has(note.competitor_id)) {
      latestFreshNotes.set(note.competitor_id, note);
    }
  }
  const nameByCompetitorId = new Map((competitors ?? []).map((competitor) => [competitor.id, competitor.name]));
  const categoryByCompetitorId = new Map((competitors ?? []).map((competitor) => [competitor.id, competitor.category]));
  const recentCompetitorContext = [...latestFreshNotes.entries()]
    .map(([id, note]) => `- ${nameByCompetitorId.get(id) ?? "Raqib"} (${categoryByCompetitorId.get(id) ?? "yo‘nalish noma’lum"}) · ${note.retrieved_at.slice(0, 10)} · ${note.summary}${note.source_url ? ` · ${note.source_url}` : ""}`)
    .join("\n") || "(so‘nggi 30 kun ichida tekshirilgan qayd yo‘q)";
  const openTaskTitles = (openTasks ?? []).map((t) => `- [${t.status}] ${t.title}`).join("\n") || "(hali yo'q)";
  const recentIdeaTitles = (recentContentIdeas ?? [])
    .map((idea) => `- [${idea.status}] ${idea.pillar ?? "rukn yo‘q"}: ${idea.title} (${idea.created_at.slice(0, 10)})`)
    .join("\n") || "(hali yo‘q)";

  return `=== BREND XOTIRASI (DB'dan, har doim eng yangi) ===
${memoryJson}

=== MAHSULOTLAR / NARXLAR (faqat shu tasdiqlangan narxlarni ishlat) ===
${productsJson}

=== E'TIROZLAR KUTUBXONASI ===
${objectionsJson}

=== MAVJUD RAQOBATCHILAR RO'YXATI (save_competitor_note'dan oldin BU YERNI tekshir — mavjud bo'lsa, ANIQ SHU NOMNI qayta ishlat, yangi variant nom o'ylab topma) ===
${competitorNames}

=== SO‘NGGI TEKSHIRILGAN RAQIB QAYDLARI (30 KUNDAN ESKISI KIRITILMAYDI) ===
${recentCompetitorContext}

=== OCHIQ VAZIFALAR (create_task'dan oldin BU YERNI tekshir — shunga o'xshash mavzuda vazifa allaqachon bo'lsa, qayta yaratma) ===
${openTaskTitles}

=== SO‘NGGI KONTENT G‘OYALARI (save_content_idea’dan oldin takrorini tekshir) ===
${recentIdeaTitles}

${GLOBAL_RULES}`;
}

export async function getAgentRoster(): Promise<AgentRow[]> {
  const admin = await createAdminClient();
  const { data } = await admin.from("ai_agents").select("*").order("created_at");
  return data ?? [];
}

export async function getAgent(key: string): Promise<AgentRow | null> {
  const admin = await createAdminClient();
  const { data } = await admin.from("ai_agents").select("*").eq("key", key).maybeSingle();
  return data;
}

export async function buildOrchestratorSystemPrompt(): Promise<string> {
  const [orchestrator, roster, brandContext] = await Promise.all([
    getAgent("orchestrator"),
    getAgentRoster(),
    buildBrandContext(),
  ]);

  const specialists = roster.filter((a) => a.key !== "orchestrator");
  const rosterList = specialists.map((a) => `- ${a.key}: ${a.name} — ${a.role_title}`).join("\n");

  return `${orchestrator?.system_prompt ?? "Sen Orchestrator Agent'san."}

=== MAVJUD MUTAXASSISLAR (delegate_to_agent'ning agent_key qiymatlari) ===
${rosterList}

${brandContext}`;
}

/**
 * Last 14 days of G'ayratjon's daily plans/check-ins — only the
 * discipline_coach agent needs this (it has to know what was planned
 * yesterday to call out what got skipped), so it's kept out of every other
 * specialist's context instead of folding it into buildBrandContext.
 */
async function buildDisciplineContext(): Promise<string> {
  const admin = await createAdminClient();
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data } = await admin
    .from("ai_daily_plans")
    .select("plan_date, focus, tasks, reflection")
    .gte("plan_date", fourteenDaysAgo)
    .order("plan_date", { ascending: false });

  return `=== SO'NGGI 14 KUNLIK REJA/CHECK-IN TARIXI (DB'dan) ===
${JSON.stringify(data ?? [], null, 2)}`;
}

/**
 * System prompt for a direct, ongoing 1:1 chat with a single specialist —
 * used by runDirectAgentChat, distinct from buildSpecialistSystemPrompt
 * (which frames a one-off task handed down by the orchestrator). Here
 * G'ayratjon is talking to the specialist himself across multiple turns,
 * so the prompt says so instead of ending on a single "SENGA BERILGAN
 * ANIQ VAZIFA" instruction.
 */
export async function buildDirectChatSystemPrompt(agent: AgentRow): Promise<string> {
  const [brandContext, disciplineContext] = await Promise.all([
    buildBrandContext(),
    agent.key === "discipline_coach" ? buildDisciplineContext() : Promise.resolve(null),
  ]);

  return `${agent.system_prompt}

${brandContext}
${disciplineContext ? `\n${disciplineContext}\n` : ""}
=== SUHBAT TURI ===
Bu orchestrator orqali berilgan bir martalik topshiriq emas — G'ayratjonning O'ZI sen bilan to'g'ridan-to'g'ri, davomiy suhbatda gaplashyapti. Kerak bo'lsa aniqlashtiruvchi savol ber, oldingi xabarlarni eslab qol, va o'z sohangdan tashqari narsa so'ralsa buni ayt (masalan moliyaviy savolga "bu savol Finance Specialist'ga tegishli" deb aytish mumkin — lekin javobni butunlay rad etma, qo'lingdan kelganini qil).`;
}

export async function buildSpecialistSystemPrompt(agent: AgentRow, taskInstruction: string): Promise<string> {
  const [brandContext, disciplineContext] = await Promise.all([
    buildBrandContext(),
    agent.key === "discipline_coach" ? buildDisciplineContext() : Promise.resolve(null),
  ]);

  return `${agent.system_prompt}

${brandContext}
${disciplineContext ? `\n${disciplineContext}\n` : ""}
=== SENGA BERILGAN ANIQ VAZIFA ===
${taskInstruction}`;
}
