import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { safeEqual } from "@/lib/call-center/elevenlabs";
import { toCcPhone } from "@/lib/call-center/phone";

const LeadSchema = z.object({
  phone: z.string().min(7).max(32),
  full_name: z.string().max(120).optional(),
  course_interest: z.string().max(120).optional(),
  source: z.string().max(60).optional(),
  // The form must show a "you may call me" checkbox; without it the lead is
  // stored but never dialled (Uzbekistan's consent rule for ad calls).
  consent: z.boolean(),
});

/**
 * Lead intake for ad forms, landing pages, Instagram/Telegram integrations
 * (and, later, other B2B customers' own forms). Authenticated per
 * organization with its intake key: header `x-cc-key`, query `org=<slug>`.
 */
export async function POST(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("org") ?? "izdosh";
  const admin = await createAdminClient();
  const { data: org } = await admin.from("cc_organizations").select("*").eq("slug", slug).maybeSingle();
  if (!org || !safeEqual(request.headers.get("x-cc-key"), org.intake_key)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const parsed = LeadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_body" }, { status: 400 });

  const phone = toCcPhone(parsed.data.phone);
  if (!phone) return NextResponse.json({ error: "invalid_phone" }, { status: 400 });

  const nowIso = new Date().toISOString();
  const consentAt = parsed.data.consent ? nowIso : null;
  const autoQueue = Boolean(consentAt) && org.auto_call_new_leads;

  const { data: existing } = await admin
    .from("cc_leads")
    .select("id, status")
    .eq("organization_id", org.id)
    .eq("phone", phone)
    .maybeSingle();

  if (existing) {
    // A repeat form submission refreshes interest but never revives a
    // do-not-call request or touches a lead that already bought.
    if (existing.status !== "do_not_call" && existing.status !== "won") {
      await admin
        .from("cc_leads")
        .update({
          full_name: parsed.data.full_name ?? undefined,
          course_interest: parsed.data.course_interest ?? undefined,
          ...(consentAt ? { consent_at: consentAt, consent_source: parsed.data.source ?? "form" } : {}),
          ...(autoQueue && ["new", "lost", "unreachable"].includes(existing.status)
            ? { status: "queued" as const, next_call_at: nowIso, attempts: 0 }
            : {}),
          updated_at: nowIso,
        })
        .eq("id", existing.id);
    }
    return NextResponse.json({ ok: true, lead_id: existing.id, duplicate: true });
  }

  const { data: lead, error } = await admin
    .from("cc_leads")
    .insert({
      organization_id: org.id,
      phone,
      full_name: parsed.data.full_name ?? null,
      course_interest: parsed.data.course_interest ?? null,
      source: parsed.data.source ?? "form",
      consent_at: consentAt,
      consent_source: consentAt ? (parsed.data.source ?? "form") : null,
      status: autoQueue ? "queued" : "new",
      next_call_at: autoQueue ? nowIso : null,
    })
    .select("id")
    .single();
  if (error || !lead) return NextResponse.json({ error: "insert_failed" }, { status: 500 });

  return NextResponse.json({ ok: true, lead_id: lead.id, queued: autoQueue });
}
