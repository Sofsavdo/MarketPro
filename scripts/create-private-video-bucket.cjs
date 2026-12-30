const { createClient } = require("@supabase/supabase-js");
async function main() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: course, error: courseError } = await db.from("courses").select("id")
    .eq("slug", "uzum-market").single();
  if (courseError || course?.id !== "6c2e5af6-df0c-4c3b-aca9-3b4bb08fb6b1") {
    throw new Error("Kutilgan Izdosh bazasi tasdiqlanmadi.");
  }
  const name = "lesson-videos-private";
  const { data: existing, error: lookupError } = await db.storage.getBucket(name);
  if (existing) {
    if (existing.public) throw new Error("Bucket mavjud va public. Uni avtomatik o‘zgartirmadim.");
    console.log("Private bucket mavjud.");
    return;
  }
  if (lookupError && !/not found|does not exist/i.test(lookupError.message)) {
    console.error("Storage lookup:", lookupError.message, lookupError.originalError?.cause?.code || "");
    throw lookupError;
  }
  const { error } = await db.storage.createBucket(name, { public: false });
  if (error) throw error;
  console.log("Private bucket yaratildi.");
}
main().catch(e => { console.error(e.message, e.originalError?.cause?.code || ""); process.exitCode = 1; });
