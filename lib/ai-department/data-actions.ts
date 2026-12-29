"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { createAdminClient } from "@/lib/supabase/server";
import type { PersonMemory, AmaliyBiznesMemory, IzdoshMemory, VoiceRulesMemory } from "@/lib/ai-department/brand-types";

export async function listContentIdeas() {
  await requireAdmin();
  const admin = await createAdminClient();
  const { data: ideas } = await admin
    .from("ai_content_ideas")
    .select("*")
    .gte("created_at", new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString())
    .order("created_at", { ascending: false })
    .limit(40);
  const ideaIds = (ideas ?? []).map((idea) => idea.id);
  const { data: scripts } = ideaIds.length
    ? await admin.from("ai_scripts").select("*").in("content_idea_id", ideaIds).order("created_at", { ascending: false })
    : { data: [] };
  return (ideas ?? []).map((idea) => ({
    ...idea,
    scripts: (scripts ?? []).filter((s) => s.content_idea_id === idea.id),
  }));
}

export async function updateContentIdeaStatus(
  id: string,
  status: "idea" | "draft" | "review" | "approved" | "published",
) {
  await requireAdmin();
  const admin = await createAdminClient();
  await admin.from("ai_content_ideas").update({ status }).eq("id", id);
  revalidatePath("/admin/ai-department/content");
}

export async function listCompetitorsWithNotes() {
  await requireAdmin();
  const admin = await createAdminClient();
  const [{ data: competitors }, { data: notes }] = await Promise.all([
    admin.from("ai_competitors").select("*").order("created_at", { ascending: false }).limit(100),
    admin.from("ai_competitor_notes").select("*").order("retrieved_at", { ascending: false }).limit(150),
  ]);
  return (competitors ?? []).map((c) => ({
    ...c,
    notes: (notes ?? []).filter((n) => n.competitor_id === c.id).slice(0, 2),
  }));
}

export async function listObjections() {
  await requireAdmin();
  const admin = await createAdminClient();
  const { data } = await admin.from("ai_objections").select("*").order("created_at", { ascending: false }).limit(50);
  return data ?? [];
}

export async function listReports() {
  await requireAdmin();
  const admin = await createAdminClient();
  const { data } = await admin
    .from("ai_reports")
    .select("*")
    .gte("period_end", new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10))
    .order("period_start", { ascending: false })
    .limit(12);
  return data ?? [];
}

/** Safe runtime status for the admin UI; never returns an API key or secret. */
export async function getAiProviderStatus() {
  await requireAdmin();
  const configured = process.env.AI_DEPARTMENT_PROVIDER?.toLowerCase();
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const provider = configured ?? (hasAnthropic ? "anthropic" : hasGemini ? "gemini" : "none");

  if (provider === "gemini") {
    return {
      provider: "Gemini",
      ready: hasGemini,
      detail: hasGemini
        ? `Tayyor · ${process.env.GEMINI_MODEL || "gemini-3.6-flash"}`
        : "GEMINI_API_KEY sozlanmagan",
    };
  }
  if (provider === "anthropic") {
    return {
      provider: "Anthropic",
      ready: hasAnthropic,
      detail: hasAnthropic
        ? hasGemini
          ? "Tayyor · xato bo‘lsa Gemini zaxiraga o‘tadi"
          : "Tayyor · Gemini zaxira kaliti ulanmagan"
        : "ANTHROPIC_API_KEY sozlanmagan",
    };
  }
  if (provider === "none") {
    return { provider: "Ulanmagan", ready: false, detail: "Railway Variables’da AI provider kalitini sozlang" };
  }
  return { provider: "Noto‘g‘ri provider", ready: false, detail: "AI_DEPARTMENT_PROVIDER: anthropic yoki gemini bo‘lishi kerak" };
}

/** key -> display name, for attributing a content idea/task/note/report/objection to the specialist that produced it. */
export async function getAgentNameMap(): Promise<Record<string, string>> {
  await requireAdmin();
  const admin = await createAdminClient();
  const { data: agents } = await admin.from("ai_agents").select("key, name");
  return Object.fromEntries((agents ?? []).map((a) => [a.key, a.name]));
}

export async function getBrandMemory() {
  await requireAdmin();
  const admin = await createAdminClient();
  const { data } = await admin.from("ai_brand_memory").select("*").eq("singleton", true).maybeSingle();
  return data;
}

export async function updateBrandMemory(fields: {
  person: PersonMemory;
  brand_amaliy_biznes: AmaliyBiznesMemory;
  brand_izdosh: IzdoshMemory;
  voice_rules: VoiceRulesMemory;
}) {
  await requireAdmin();
  const admin = await createAdminClient();

  await admin
    .from("ai_brand_memory")
    .update({
      person: fields.person,
      brand_amaliy_biznes: fields.brand_amaliy_biznes,
      brand_izdosh: fields.brand_izdosh,
      voice_rules: fields.voice_rules,
    })
    .eq("singleton", true);
  revalidatePath("/admin/ai-department/brand");
}
