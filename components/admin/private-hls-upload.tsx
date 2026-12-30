"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { finalizePrivateHls } from "@/lib/lms/secure-video-actions";

const filePattern = /^(index\.m3u8|key\.bin|seg_\d{5}\.ts)$/;
const bucketName = "lesson-videos-private";

export function PrivateHlsUpload({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function upload(fileList: FileList) {
    const files = Array.from(fileList).filter(f => filePattern.test(f.name));
    if (!files.some(f => f.name === "index.m3u8") || !files.some(f => f.name === "key.bin") ||
        !files.some(f => f.name.endsWith(".ts")) || files.length > 2002 ||
        new Set(files.map(f => f.name)).size !== files.length || files.some(f => !f.size)) {
      setFailed(true);
      setMessage("index.m3u8, key.bin va video qismlari bor bitta HLS papkani tanlang.");
      return;
    }
    setBusy(true);
    setFailed(false);
    const packageId = crypto.randomUUID();
    const storage = createClient().storage.from(bucketName);
    try {
      let done = 0;
      for (let i = 0; i < files.length; i += 20) {
        const batch = files.slice(i, i + 20);
        const response = await fetch(`/api/admin/lessons/${lessonId}/private-hls`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ packageId, files: batch.map(f => f.name) }),
        });
        const result = await response.json().catch(() => null) as {
          error?: string; files?: Array<{ name: string; path: string; token: string }>
        } | null;
        if (!response.ok || !result?.files) throw new Error(result?.error ?? "Yuklashga ruxsat olinmadi.");
        for (let j = 0; j < batch.length; j += 4) {
          await Promise.all(batch.slice(j, j + 4).map(async file => {
            const target = result.files!.find(f => f.name === file.name);
            if (!target) throw new Error("Fayl uchun ruxsat topilmadi.");
            const type = file.name.endsWith(".ts") ? "video/mp2t" :
              file.name.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "application/octet-stream";
            const { error } = await storage.uploadToSignedUrl(target.path, target.token, file, { contentType: type });
            if (error) throw new Error("Fayl yuklanmadi: " + file.name);
            done++;
          }));
          setMessage(`Yuklanmoqda: ${done}/${files.length}`);
        }
      }
      setMessage("Video qismlari tekshirilmoqda...");
      await finalizePrivateHls(lessonId, packageId);
      setMessage("Yopiq video saqlandi.");
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Yuklashda xatolik.");
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-2 rounded-xl border border-slate-700 p-4">
      <p className="text-sm font-semibold text-white">Izdosh yopiq video ombori</p>
      <p className="text-xs text-slate-400">Tayyorlangan HLS papkasini tanlang. Videoni faqat kursga ruxsati bor o‘quvchi ko‘radi.</p>
      <label className={`inline-block rounded-lg bg-amber-400 px-4 py-2 text-sm font-medium text-slate-950 ${busy ? "opacity-50" : "cursor-pointer"}`}>
        HLS papkasini yuklash
        <input type="file" multiple {...{ webkitdirectory: "", directory: "" }} disabled={busy} className="hidden"
          onChange={e => { const files = e.currentTarget.files; if (files?.length) void upload(files); e.currentTarget.value = ""; }} />
      </label>
      {message && <p role="status" className={failed ? "text-sm text-red-400" : "text-sm text-slate-300"}>{message}</p>}
    </div>
  );
}
