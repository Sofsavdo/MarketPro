import { NextResponse } from "next/server";
import { getConfiguredVoiceAgent, getVoiceConversation } from "@/lib/voice-sales/elevenlabs";
import { createAdminClient } from "@/lib/supabase/server";

const TIERS = ["start", "standard", "pro"] as const;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const conversationId = typeof body?.conversation_id === "string" ? body.conversation_id : "";
    const slug = typeof body?.course_slug === "string" ? body.course_slug : "";
    const tier = typeof body?.tier === "string" ? body.tier : "";
    if (!conversationId || !/^[a-z0-9-]{1,100}$/.test(slug) || !TIERS.includes(tier as (typeof TIERS)[number])) {
      return NextResponse.json({ ok: false, error: "conversation_id, course_slug va tier kerak" }, { status: 400 });
    }

    // The supplied agent calls this legacy tool without webhook auth headers.
    // Confirm the conversation belongs to our ElevenLabs agent before returning
    // purchase data, so the route cannot be used as a public course scraper.
    const conversation = await getVoiceConversation(conversationId);
    const { agentId } = await getConfiguredVoiceAgent();
    if (!agentId) return NextResponse.json({ ok: false, error: "agent sozlanmagan" }, { status: 503 });
    if (conversation.agent_id !== agentId) return NextResponse.json({ ok: false, error: "agent mos kelmadi" }, { status: 403 });

    const admin = await createAdminClient();
    const { data: course, error } = await admin.from("courses")
      .select("slug, title_uz, title_ru, title_en, price_start, price_standard, price_pro")
      .eq("slug", slug).eq("is_published", true).maybeSingle();
    if (error || !course) return NextResponse.json({ ok: false, error: "Kurs topilmadi yoki nashr qilinmagan" }, { status: 404 });
    const price = tier === "start" ? course.price_start : tier === "pro" ? course.price_pro : course.price_standard;
    const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://izdosh.uz").replace(/\/$/, "");
    const paymentUrl = `${site}/uz/courses/${course.slug}`;
    return NextResponse.json({
      ok: true,
      course_title: course.title_uz,
      selected_tier: tier,
      price_uzs: price,
      payment_url: paymentUrl,
      sms_delivery: "not_configured",
      message: "Havolani mijozga ovozda ayting. SMS provayderi sozlanmagani sababli SMS yuborilmadi va yuborilgan deb aytmang.",
    });
  } catch (error) {
    console.error("[voice-sales/payment-link]", error);
    return NextResponse.json({ ok: false, error: "ElevenLabs tekshiruvi yoki kurs ma’lumotida xato" }, { status: 502 });
  }
}
