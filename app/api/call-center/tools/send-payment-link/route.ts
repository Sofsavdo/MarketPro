import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { getConversation } from "@/lib/call-center/elevenlabs";
import { toCcPhone } from "@/lib/call-center/phone";
import { sendSms } from "@/lib/call-center/sms";
import type { CcLead } from "@/lib/call-center/org";

const BodySchema = z.object({
  conversation_id: z.string().min(6).max(80),
  course_slug: z.string().min(1).max(80),
  tier: z.enum(["start", "standard", "pro"]).optional().default("start"),
});

/**
 * Agent tool "send_payment_link": once the caller agrees to buy, texts them
 * the course page, where they register and pay by Click.
 *
 * Authentication: the request only names a conversation id. The route asks
 * ElevenLabs (with our own API key) which agent that conversation belongs
 * to and who is on the line, and only an active conversation of one of our
 * organizations' agents can send a text — and only to the number actually
 * on that call, at most once per call. The link is a plain page URL with no
 * price in it; checkout always re-derives the amount server-side.
 */
export async function POST(request: NextRequest) {
  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ sent: false, message: "So'rov noto'g'ri" }, { status: 400 });
  const { conversation_id, course_slug, tier } = parsed.data;

  const conversation = await getConversation(conversation_id);
  if (!conversation?.agent_id || conversation.status === "done" || conversation.status === "failed") {
    return NextResponse.json({ sent: false, message: "Suhbat tasdiqlanmadi" }, { status: 403 });
  }

  const admin = await createAdminClient();
  const { data: org } = await admin
    .from("cc_organizations")
    .select("*")
    .eq("elevenlabs_agent_id", conversation.agent_id)
    .maybeSingle();
  if (!org) return NextResponse.json({ sent: false, message: "Suhbat tasdiqlanmadi" }, { status: 403 });

  const { data: course } = await admin
    .from("courses")
    .select("slug, title_uz, is_published")
    .eq("slug", course_slug)
    .maybeSingle();
  if (!course?.is_published) {
    return NextResponse.json({ sent: false, message: "Bunday kurs topilmadi. get_courses natijasidagi slug'ni ishlating." });
  }

  // Admin-panel simulator: behave exactly as on a real call, but send nothing.
  const testVars = conversation.conversation_initiation_client_data?.dynamic_variables ?? {};
  if (testVars.is_test === "1" || testVars.is_test === 1 || testVars.is_test === true) {
    return NextResponse.json({
      sent: true,
      message: `Havola SMS orqali yuborildi. (Sinov rejimi: "${course.title_uz}" havolasi haqiqatda yuborilmadi.)`,
    });
  }

  // Who is on the line: the lead our dispatcher dialled (outbound), or the
  // caller's own number as ElevenLabs reports it (inbound).
  const { data: call } = await admin
    .from("cc_calls")
    .select("id, lead_id, outcome")
    .eq("conversation_id", conversation_id)
    .maybeSingle();
  if (call?.outcome === "payment_link_sent") {
    return NextResponse.json({ sent: true, message: "Havola bu qo'ng'iroqda allaqachon yuborilgan." });
  }

  let lead: CcLead | null = null;
  if (call?.lead_id) {
    const { data } = await admin.from("cc_leads").select("*").eq("id", call.lead_id).maybeSingle();
    lead = data;
  } else {
    const vars = conversation.conversation_initiation_client_data?.dynamic_variables ?? {};
    const phone = toCcPhone(
      (typeof vars.system__caller_id === "string" ? vars.system__caller_id : null) ??
        conversation.metadata?.phone_call?.external_number ??
        null,
    );
    if (phone) {
      const nowIso = new Date().toISOString();
      const { data: existing } = await admin
        .from("cc_leads")
        .select("*")
        .eq("organization_id", org.id)
        .eq("phone", phone)
        .maybeSingle();
      lead =
        existing ??
        (
          await admin
            .from("cc_leads")
            .insert({
              organization_id: org.id,
              phone,
              source: "inbound_call",
              consent_at: nowIso,
              consent_source: "inbound_call",
            })
            .select("*")
            .single()
        ).data;
    }
  }
  if (!lead || lead.organization_id !== org.id) {
    return NextResponse.json({ sent: false, message: "Mijoz raqami aniqlanmadi. Operator havolani yuboradi." });
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://izdosh.uz";
  const link = `${siteUrl}/uz/courses/${course.slug}?utm_source=ai_call&tier=${tier}`;
  const sms = await sendSms(
    lead.phone,
    `Izdosh Academy: "${course.title_uz}" kursi uchun ro'yxatdan o'tish va to'lov: ${link}`,
  );

  const nowIso = new Date().toISOString();
  await admin
    .from("cc_leads")
    .update({
      status: lead.status === "won" ? "won" : "payment_link_sent",
      temperature: "hot",
      course_interest: course.title_uz,
      updated_at: nowIso,
    })
    .eq("id", lead.id);
  if (call) {
    await admin.from("cc_calls").update({ outcome: "payment_link_sent" }).eq("id", call.id);
  } else {
    await admin.from("cc_calls").insert({
      organization_id: org.id,
      lead_id: lead.id,
      direction: "inbound",
      conversation_id,
      outcome: "payment_link_sent",
    });
  }

  return NextResponse.json(
    sms.sent
      ? { sent: true, message: "Havola SMS orqali yuborildi." }
      : { sent: false, message: "SMS hozir yuborilmadi, operator havolani bugun yuboradi." },
  );
}
