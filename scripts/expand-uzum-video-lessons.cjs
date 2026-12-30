// Dry-run by default. Apply with: railway run node scripts/expand-uzum-video-lessons.cjs --apply
// Existing lesson IDs, videos, quizzes, materials and progress are retained.
const { createClient } = require("@supabase/supabase-js");
const fs = require("node:fs");
const path = require("node:path");
const { lessons } = require("./uzum-course-data.cjs");
const oldIds = [
  "3e9b4c30-1acd-46fe-9c29-78a09b6ffc97", "1e6be3a9-26ae-49c7-9125-243db746e0c7",
  "ecaa90d2-795e-4b1a-8c09-70c92471bdc5", "2acd18b2-ad2f-4d85-a99f-339b3fc3a3ac",
  "9aae164c-5538-421e-a99e-1349bc944de0", "378afd9f-51f4-49d4-9f4f-aefc9e077f80",
  "1c92ba94-3731-4fdf-9f8c-e5c687994722", "bca18279-acb5-4f80-932e-836bdcdcc8b6",
  "d1b13bea-81e5-4bdb-a8fb-05d6de071430", "5ea072bf-d331-4f39-9f64-8298b0f66b87",
  "4854667a-c36b-4278-b98d-95fa4b724e9a", "7d24b87a-b82a-4eef-950a-0bc675ce0fd0",
];
const existing = lessons.map(l => ({ id: l.id || oldIds[l.old], title: l.title, notes: l.notes }));
const extra = (n, title, notes) => ({
  id: `b64d1d42-49ca-4b60-a900-${String(n).padStart(12, "0")}`, title, notes,
});
const plan = [
  [0, existing[0]], [0, existing[1]], [0, existing[2]], [0, existing[3]],
  [1, existing[4]], [1, existing[5]],
  [1, extra(1, "Amaliyot: Seller’da mahsulot kartochkasini yaratish", "Kategoriya, nom, variant, xususiyat, tavsif va narxni real kabinetda ko‘rsating. Saqlash va moderatsiyaga yuborishdan oldin ma’lumotni tekshiring.\nTopshiriq: bitta mahsulot kartochkasini tayyorlang. Takroriy kartochka yaratishdan saqlaning." )],
  [1, existing[6]],
  [1, extra(2, "Amaliyot: rasmlarni yuklash va moderatsiya", "Asosiy va qo‘shimcha rasmlarni yuklashni, xususiyatlar bilan mosligini va moderatsiya holatini ko‘rsating. Rad etilgan bo‘lsa sababini tekshiring.\nTopshiriq: rasmlar va tekshiruv ro‘yxatini tayyorlang.")],
  [2, existing[7]],
  [2, extra(3, "Amaliyot: mahsulotni qadoqlash va yorliqlash", "Real mahsulotni qadoqlang, SKU va yorliq mosligini tekshiring, kodni skanerlang. Shaxsiy ma’lumotlarni ko‘rsatmang.\nTopshiriq: qadoq xarajatini hisoblang va tekshiruv ro‘yxatini to‘ldiring.")],
  [2, extra(4, "Omborga yuborish va qabul jarayoni", "Sinov partiyasi hajmini talab, budjet va saqlash xarajatiga qarab belgilang. SKU bo‘yicha miqdorni ajrating.\nTopshiriq: yuborish rejasini tuzing va rasmiy talablarni tekshiring.")],
  [2, extra(5, "Amaliyot: Seller’da yetkazma yaratish", "Kabinetda yetkazma yaratish, SKU, miqdor, ombor va vaqtni tekshirish hamda hujjatlarni tayyorlashni ko‘rsating. Amaldagi qoidalarga rioya qiling.\nTopshiriq: yetkazma ma’lumotlarini tekshiring." )],
  [2, extra(6, "Amaliyot: omborga topshirish va qabulni tekshirish", "Quti va hujjatlarni tekshiring. Kabinetda yuborilgan hamda qabul qilingan miqdorni SKU bo‘yicha solishtiring. Tafovut bo‘lsa dalillarni saqlab, rasmiy yordamga murojaat qiling.\nTopshiriq: qabul hisobotini tahlil qiling.")],
  [2, { ...existing[8], title: "FBS buyurtmalari va hisob-kitobni boshqarish" }],
  [2, existing[9]],
  [2, { ...existing[11], title: "Qaytarishlar, nizolar va mahsulot sifatini yaxshilash", notes: existing[11].notes + "\nQaytarish holatini kabinetda tekshiring, SKU, dalillar va murojaatni ko‘rsating. Shikoyat sabablarini guruhlab, takrorlanishning oldini oling." }],
  [3, existing[10]],
  [3, extra(7, "Amaliyot: Seller’da reklama kampaniyasini sozlash", "Kabinetda mavjud reklama vositasini, mahsulotni, budjet va stavkani ko‘rsating. Tasdiqlashdan oldin xarajat shartlarini tekshiring. Pullik kampaniyani ruxsatsiz ishga tushirmang.\nTopshiriq: sinov budjeti va to‘xtatish mezonini yozing.")],
  [3, existing[12]],
  [3, extra(8, "Amaliyot: Seller analitikasini o‘qish", "Davr va mahsulotni tanlang. Voronka, sotuv, qaytarish va reklama xarajatlarini solishtiring. Tushum bilan foydani ajrating.\nTopshiriq: uchta kuzatuv va bitta keyingi harakatni yozing.")],
  [3, existing[13]],
];
const practiceQuestions = [
  ["Kartochka yaratishda nimani tekshirasiz?", ["Kategoriya va haqiqiy xususiyatlarni", "Faqat rasm rangini", "Faqat nom uzunligini"]],
  ["Moderatsiya rad etsa nima qilasiz?", ["Sababini tekshirib tuzatasiz", "Bir xil nusxalarni yaratasiz", "Noto‘g‘ri ma’lumot qo‘shasiz"]],
  ["Yorliqni yopishtirgach nimani tekshirasiz?", ["Kod o‘qilishi va SKU mosligini", "Faqat rangni", "Faqat quti sonini"]],
  ["Sinov partiyasi hajmini nima asosida tanlaysiz?", ["Talab va budjet asosida", "Har doim 100 dona", "Faqat raqobatchi soni bilan"]],
  ["Yetkazma yaratishda miqdor nimaga mos bo‘lishi kerak?", ["SKU bo‘yicha haqiqiy miqdorga", "Faqat jami taxminga", "Reklama budjetiga"]],
  ["Qabulda tafovut chiqsa nima qilasiz?", ["SKU va dalolatnomani solishtirasiz", "Natijani taxmin qilasiz", "Barcha yozuvni o‘chirasiz"]],
  ["Kampaniyani yoqishdan oldin nimani tekshirasiz?", ["Budjet va to‘lov shartlarini", "Faqat nomini", "Faqat rangini"]],
  ["Analitikada davrlarni qanday solishtirasiz?", ["Teng davr va bir xil ko‘rsatkichlar bilan", "Har xil davrlarni aralashtirib", "Faqat eng katta raqam bilan"]],
];

async function main() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw Error("Supabase environment missing");
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const checked = r => { if (r.error) throw Error(r.error.message); return r.data; };
  const course = checked(await db.from("courses").select("id,slug").eq("slug", "uzum-market").single());
  const modules = checked(await db.from("modules").select("*").eq("course_id", course.id).order("order_index"));
  const current = checked(await db.from("lessons").select("*").eq("course_id", course.id));
  const expected = new Set(existing.map(l => l.id));
  const allowed = new Set(plan.map(([, l]) => l.id));
  if (modules.length !== 4 || [...expected].some(id => !current.some(l => l.id === id)) ||
      current.some(l => !allowed.has(l.id))) throw Error("Unexpected course structure; no changes made");
  const ids = [...allowed];
  const questions = checked(await db.from("quiz_questions").select("*").in("lesson_id", ids));
  const materials = checked(await db.from("lesson_materials").select("*").in("lesson_id", ids));
  console.log(JSON.stringify({ current: current.length, planned: plan.length, mode: process.argv.includes("--apply") ? "apply" : "dry-run" }));
  if (!process.argv.includes("--apply")) return;
  const dir = path.join(process.cwd(), ".local-course-backups");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "uzum-before-22-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json"),
    JSON.stringify({ course, modules, lessons: current, questions, materials }, null, 2));
  for (let i = 0; i < plan.length; i++) {
    const [moduleIndex, lesson] = plan[i];
    const fields = { course_id: course.id, module_id: modules[moduleIndex].id, order_index: i,
      title_uz: lesson.title, content_uz: lesson.notes };
    if (current.some(l => l.id === lesson.id)) {
      checked(await db.from("lessons").update(fields).eq("id", lesson.id).eq("course_id", course.id));
    } else {
      checked(await db.from("lessons").insert({ id: lesson.id, ...fields, title_ru: lesson.title,
        title_en: lesson.title, video_url: "", is_free_preview: false }));
    }
    if (lesson.id.startsWith("b64d1d42-49ca-4b60-a900-") &&
        !questions.some(q => q.lesson_id === lesson.id)) {
      const [question, options] = practiceQuestions[Number(lesson.id.slice(-12)) - 1];
      checked(await db.from("quiz_questions").insert({ lesson_id: lesson.id,
        question_uz: question, question_ru: question, question_en: question,
        options_uz: options, options_ru: options, options_en: options, correct_index: 0, order_index: 0 }));
    }
  }
  console.log("Updated 22 lessons; existing video and progress fields preserved.");
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
