import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    courseId?: unknown;
    email?: unknown;
    phone?: unknown;
  } | null;

  const courseId = typeof body?.courseId === "string" ? body.courseId.trim() : "";
  const trimmedEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const trimmedPhone = typeof body?.phone === "string" ? body.phone.trim() : "";
  // Loose but real check — this list is a marketing/sales contact list an
  // operator later emails by hand, so a garbage string here isn't just
  // untidy data, it's a lead nobody can actually reach.
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(courseId) ||
    trimmedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) ||
    trimmedPhone.length > 32
  ) {
    return NextResponse.json({ error: "missing_fields" }, { status: 400 });
  }

  const admin = await createAdminClient();
  const { data: existing } = await admin
    .from("waitlist")
    .select("id")
    .eq("course_id", courseId)
    .ilike("email", trimmedEmail)
    .maybeSingle();
  if (existing) return NextResponse.json({ ok: true });

  const { error } = await admin
    .from("waitlist")
    .insert({ course_id: courseId, email: trimmedEmail, phone: trimmedPhone || null });

  if (error) {
    return NextResponse.json({ error: "could_not_join" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
