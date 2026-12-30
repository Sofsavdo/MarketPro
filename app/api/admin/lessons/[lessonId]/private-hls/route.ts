import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { createAdminClient } from "@/lib/supabase/server";
import { HLS_FILE_PATTERN, UUID_PATTERN, VIDEO_BUCKET } from "@/lib/video/private-hls";

export async function POST(request: NextRequest, { params }: { params: Promise<{ lessonId: string }> }) {
  try { await requireAdmin(); } catch { return NextResponse.json({ error: "Ruxsat yo‘q." }, { status: 401 }); }
  const { lessonId } = await params;
  const body = await request.json().catch(() => null) as { packageId?: string; files?: unknown } | null;
  if (!UUID_PATTERN.test(lessonId) || !body?.packageId || !UUID_PATTERN.test(body.packageId) ||
      !Array.isArray(body.files) || !body.files.length || body.files.length > 20 ||
      body.files.some(f => typeof f !== "string" || !HLS_FILE_PATTERN.test(f)) ||
      new Set(body.files).size !== body.files.length) {
    return NextResponse.json({ error: "HLS fayllari noto‘g‘ri." }, { status: 400 });
  }
  const admin = await createAdminClient();
  const { data: lesson } = await admin.from("lessons").select("id").eq("id", lessonId).maybeSingle();
  if (!lesson) return NextResponse.json({ error: "Dars topilmadi." }, { status: 404 });
  const bucket = admin.storage.from(VIDEO_BUCKET);
  const results = await Promise.all((body.files as string[]).map(async name => {
    const path = `${lessonId}/${body.packageId}/${name}`;
    const { data, error } = await bucket.createSignedUploadUrl(path);
    return error || !data ? null : { name, path, token: data.token };
  }));
  if (results.some(r => !r)) return NextResponse.json({ error: "Yopiq video omboriga ulanib bo‘lmadi." }, { status: 503 });
  return NextResponse.json({ files: results }, { headers: { "Cache-Control": "no-store" } });
}
