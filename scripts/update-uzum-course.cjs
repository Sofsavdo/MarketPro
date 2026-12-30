// Run with Railway environment variables. Dry run unless --apply is supplied.
// Existing lesson and module IDs are retained to preserve videos and progress.
const { createClient } = require("@supabase/supabase-js");
const fs = require("node:fs");
const path = require("node:path");
const { modules, lessons, extraQuizzes } = require("./uzum-course-data.cjs");
const moduleIds = [
  "3a989ed0-24ee-4c9d-9a8b-db75545f88ab",
  "89bbba3d-f146-411a-a780-ebda1e20efaa",
  "6a64bf80-91ad-42d6-9f24-73d608f8be99",
  "bb421cbd-b00b-45e4-ba8c-22b5a1519b6c",
];
const oldIds = [
  "3e9b4c30-1acd-46fe-9c29-78a09b6ffc97",
  "1e6be3a9-26ae-49c7-9125-243db746e0c7",
  "ecaa90d2-795e-4b1a-8c09-70c92471bdc5",
  "2acd18b2-ad2f-4d85-a99f-339b3fc3a3ac",
  "9aae164c-5538-421e-a99e-1349bc944de0",
  "378afd9f-51f4-49d4-9f4f-aefc9e077f80",
  "1c92ba94-3731-4fdf-9f8c-e5c687994722",
  "bca18279-acb5-4f80-932e-836bdcdcc8b6",
  "d1b13bea-81e5-4bdb-a8fb-05d6de071430",
  "5ea072bf-d331-4f39-9f64-8298b0f66b87",
  "4854667a-c36b-4278-b98d-95fa4b724e9a",
  "7d24b87a-b82a-4eef-950a-0bc675ce0fd0",
];
const resources = {
  1: ["Mahsulot tanlash jadvali", "mahsulot-tanlash.csv"],
  2: ["Foyda hisoblash jadvali", "foyda-hisobi.csv"],
  3: ["Yetkazib beruvchi jadvali", "yetkazib-beruvchi.csv"],
  4: ["Do‘kon ochish chek-listi", "dokon-cheklist.csv"],
  5: ["Kartochka shabloni", "kartochka.csv"],
  7: ["Logistika chek-listi", "logistika.csv"],
  8: ["Buyurtma hisobi", "buyurtma.csv"],
  10: ["Reklama sinovi", "reklama.csv"],
  12: ["Haftalik savdo hisoboti", "savdo-hisobi.csv"],
  13: ["30 kunlik reja", "reja.csv"],
};
async function main() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const checked = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
  const course = checked(await db.from("courses").select("id,slug").eq("slug", "uzum-market").single());
  const currentModules = checked(await db.from("modules").select("*").eq("course_id", course.id));
  const currentLessons = checked(await db.from("lessons").select("*").eq("course_id", course.id));
  const ids = new Set(currentLessons.map(l => l.id));
  const allowed = new Set([...oldIds, ...lessons.map(l => l.id).filter(Boolean)]);
  if (oldIds.some(id => !ids.has(id)) || moduleIds.some(id => !currentModules.some(m => m.id === id)) ||
      currentLessons.some(l => !allowed.has(l.id)) || currentModules.length !== 4) {
    throw new Error("Course structure differs from the reviewed structure. No changes made.");
  }
  const allIds = [...allowed];
  const questions = checked(await db.from("quiz_questions").select("*").in("lesson_id", allIds));
  const materials = checked(await db.from("lesson_materials").select("*").in("lesson_id", allIds));
  console.log(JSON.stringify({ course: course.slug, modules: modules.length, lessons: lessons.length,
    existing: currentLessons.length, questions: questions.length, materials: materials.length,
    mode: process.argv.includes("--apply") ? "apply" : "dry-run" }));
  if (!process.argv.includes("--apply")) return;
  const dir = path.join(process.cwd(), ".local-course-backups");
  fs.mkdirSync(dir, { recursive: true });
  const backup = path.join(dir, "uzum-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json");
  fs.writeFileSync(backup, JSON.stringify({ course, modules: currentModules, lessons: currentLessons, questions, materials }, null, 2));
  console.log("Backup:", backup);
  for (let i = 0; i < modules.length; i++) {
    checked(await db.from("modules").update({ title_uz: modules[i], title_ru: modules[i], title_en: modules[i], order_index: i + 1 }).eq("id", moduleIds[i]));
  }
  for (let i = 0; i < lessons.length; i++) {
    const l = lessons[i], id = l.id || oldIds[l.old];
    const fields = { course_id: course.id, module_id: moduleIds[l.module], title_uz: l.title,
      title_ru: l.title, title_en: l.title, content_uz: l.notes, order_index: i };
    if (ids.has(id)) checked(await db.from("lessons").update(fields).eq("id", id));
    else checked(await db.from("lessons").insert({ id, ...fields, title_ru: l.title, title_en: l.title,
      video_url: "", is_free_preview: false }));
    // Keep any instructor-created questions or resources. Never replace them.
    for (const [order_index, [question, options, correct_index]] of [l.quiz, ...extraQuizzes[i]].entries()) {
      if (!questions.some(q => q.lesson_id === id && q.order_index === order_index)) {
        // Rotate the correct option to avoid a predictable answer position.
        const shift = order_index === 0 ? 0 : (i + order_index) % options.length;
        const rotated = [...options.slice(shift), ...options.slice(0, shift)];
        checked(await db.from("quiz_questions").insert({ lesson_id: id, question_uz: question,
          question_ru: question, question_en: question,
          options_en: rotated, options_uz: rotated, options_ru: rotated,
          correct_index: (correct_index - shift + options.length) % options.length, order_index }));
      }
    }
    if (resources[i]) {
      const [title, file] = resources[i], file_url = "/course-materials/" + file;
      if (!materials.some(m => m.lesson_id === id && m.file_url === file_url)) {
        checked(await db.from("lesson_materials").insert({ lesson_id: id, title_uz: title,
          title_ru: title, title_en: title, file_url, file_type: "link", order_index: 0 }));
      }
    }
  }
  console.log("Updated", lessons.length, "lessons. Existing video fields and progress were preserved.");
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
