import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckCircle2 } from "lucide-react";
import {
  updateLesson,
  removeLessonVideo,
  addQuizQuestion,
  deleteQuizQuestion,
  addLessonMaterial,
  deleteLessonMaterial,
} from "@/lib/lms/admin-actions";
import { PrivateHlsUpload } from "@/components/admin/private-hls-upload";
import { SecureHlsVideo } from "@/components/course/secure-hls-video";
import { privateHlsId } from "@/lib/video/private-hls";
import { DeleteVideoButton } from "@/components/admin/delete-video-button";
import { ConfirmDeleteForm } from "@/components/admin/confirm-delete-form";
import { getBunnyEmbedUrlSafe } from "@/lib/video/bunny";
import { BunnyConnectionCheck } from "@/components/admin/bunny-connection-check";

const FILE_TYPE_LABELS: Record<string, string> = {
  pdf: "PDF",
  pptx: "PPTX (taqdimot)",
  doc: "Word hujjat",
  image: "Rasm",
  link: "Havola",
};

export default async function AdminLessonEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ lessonId: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { lessonId } = await params;
  const { saved, error } = await searchParams;
  const supabase = await createAdminClient();
  const { data: lesson } = await supabase
    .from("lessons")
    .select("*")
    .eq("id", lessonId)
    .maybeSingle();
  if (!lesson) notFound();

  const [{ data: course }, { data: questions }, { data: materials }] = await Promise.all([
    supabase
      .from("courses")
      .select("id, slug, title_uz")
      .eq("id", lesson.course_id)
      .maybeSingle(),
    supabase
      .from("quiz_questions")
      .select("*")
      .eq("lesson_id", lessonId)
      .order("order_index", { ascending: true }),
    supabase
      .from("lesson_materials")
      .select("*")
      .eq("lesson_id", lessonId)
      .order("order_index", { ascending: true }),
  ]);

  const updateLessonWithId = updateLesson.bind(null, lessonId);
  const addQuizQuestionWithId = addQuizQuestion.bind(null, lessonId);
  const addLessonMaterialWithId = addLessonMaterial.bind(null, lessonId);

  return (
    <div>
      {course && (
        <Link
          href={`/admin/courses/${course.id}`}
          className="text-sm text-slate-400 hover:text-white"
        >
          ← {course.title_uz}
        </Link>
      )}
      <h1 className="mt-2 text-2xl font-bold text-white">{lesson.title_uz}</h1>

      {saved === "1" && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> Saqlandi!
        </div>
      )}
      {error === "preview-title" && (
        <div role="alert" className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Bepul ochish uchun sarlavhada “Tanishuv” yoki “Tanishtiruv” bo‘lishi kerak. Boshqa darslar xariddan keyin ochiladi.
        </div>
      )}
      {error === "thumbnail-schema" && (
        <div role="alert" className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm leading-6 text-amber-200">
          Dars rasmi saqlanmadi: Supabase’da `supabase/migrations/202612260001_lesson_thumbnail_url.sql` migratsiyasini qo‘llang, so‘ng qayta urinib ko‘ring.
        </div>
      )}

      <h2 className="mt-8 text-xl font-semibold text-white">Dars videosi</h2>
      <p className="mt-1 text-sm text-slate-500">
        Yopiq video papkasini tayyorlab yuklang. Eski Bunny videolari saqlanadi.
      </p>
      <div className="mt-4 max-w-2xl"><PrivateHlsUpload lessonId={lessonId} /></div>
      <div className="mt-4 max-w-md">
        {privateHlsId(lesson.video_url) ? (
          <SecureHlsVideo url={`/api/lessons/${lesson.id}/hls`} />
        ) : lesson.bunny_video_id ? (
          <div className="space-y-2">
            <BunnyConnectionCheck />
            {(() => {
              const embedUrl = getBunnyEmbedUrlSafe(lesson.bunny_video_id);
              return embedUrl ? (
                <div className="aspect-video overflow-hidden rounded-lg border border-slate-800 bg-black">
                  <iframe
                    src={embedUrl}
                    className="h-full w-full"
                    allow="accelerometer;encrypted-media;picture-in-picture;"
                    allowFullScreen
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
                  Video biriktirilgan, lekin BUNNY_STREAM_* muhit o&apos;zgaruvchilari
                  sozlanmagan — Railway&apos;ga qo&apos;shing.
                </div>
              );
            })()}
            <DeleteVideoButton action={removeLessonVideo.bind(null, lessonId)} />
          </div>
        ) : null}
      </div>

      <form action={updateLessonWithId} className="mt-8 max-w-2xl space-y-6">
        <Field label="Dars sarlavhasi (o‘zbekcha)" name="title_uz" defaultValue={lesson.title_uz} />
        <details className="rounded-xl border border-slate-800 p-4">
          <summary className="cursor-pointer text-sm font-medium text-slate-300">Ruscha yoki inglizcha sarlavha</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Sarlavha (RU)" name="title_ru" defaultValue={lesson.title_ru} />
            <Field label="Sarlavha (EN)" name="title_en" defaultValue={lesson.title_en} />
          </div>
        </details>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="thumbnail_file">
            Dars rasmi (kurs dasturi ro&apos;yxatida ko&apos;rinadi, JPG/PNG/WEBP, 5 MB gacha)
          </Label>
          {lesson.thumbnail_url && (
            // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage URL, not an optimizable local asset
            <img
              src={lesson.thumbnail_url}
              alt=""
              className="h-24 w-40 rounded-lg border border-slate-800 object-cover"
            />
          )}
          <input
            id="thumbnail_file"
            name="thumbnail_file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-amber-500 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-950 hover:file:bg-amber-400"
          />
        </div>

        <Field label="Dars matni (o‘zbekcha)" name="content_uz" defaultValue={lesson.content_uz ?? ""} textarea />
        <details className="rounded-xl border border-slate-800 p-4">
          <summary className="cursor-pointer text-sm font-medium text-slate-300">Ruscha yoki inglizcha dars matni</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Matn (RU)" name="content_ru" defaultValue={lesson.content_ru ?? ""} textarea />
            <Field label="Matn (EN)" name="content_en" defaultValue={lesson.content_en ?? ""} textarea />
          </div>
        </details>

        <div className="rounded-xl border border-slate-800 p-4">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              name="is_free_preview"
              defaultChecked={lesson.is_free_preview}
              className="accent-amber-500"
            />
            Bepul tanishtiruv videosi sifatida ochish
          </label>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Mehmonlarga faqat sarlavhasida “Tanishuv” yoki “Tanishtiruv” so‘zi bor va shu belgi yoqilgan dars bepul ko‘rinadi. Boshqa darslar xariddan keyin ochiladi.
          </p>
        </div>

        <Button type="submit">Saqlash</Button>
      </form>

      <h2 className="mt-12 text-xl font-semibold text-white">Qo&apos;shimcha materiallar</h2>
      <p className="mt-1 text-sm text-slate-500">
        PDF, PPTX taqdimot yoki boshqa hujjatlar — dars videosidan tashqari (yoki
        o&apos;rniga) o&apos;quvchiga ko&apos;rgazmali material sifatida beriladi.
      </p>

      <div className="mt-4 space-y-2">
        {(materials ?? []).map((material) => (
          <div
            key={material.id}
            className="flex items-center justify-between gap-4 rounded-lg border border-slate-800 px-4 py-2 text-sm"
          >
            <a
              href={material.file_url}
              target="_blank"
              rel="noreferrer"
              className="text-slate-200 hover:text-amber-400 hover:underline"
            >
              {material.title_uz}{" "}
              <span className="text-slate-500">
                ({FILE_TYPE_LABELS[material.file_type] ?? material.file_type})
              </span>
            </a>
            <ConfirmDeleteForm
              action={deleteLessonMaterial.bind(null, material.id, lessonId)}
              message="Materialni o'chirishni tasdiqlaysizmi?"
            >
              <button type="submit" className="shrink-0 text-red-400 hover:underline">
                O&apos;chirish
              </button>
            </ConfirmDeleteForm>
          </div>
        ))}
      </div>

      <details className="mt-4 rounded-lg border border-dashed border-slate-800 p-4">
        <summary className="cursor-pointer text-sm font-medium text-amber-400">
          + Material qo&apos;shish
        </summary>
        <form action={addLessonMaterialWithId} className="mt-4 max-w-2xl space-y-4">
          <Field label="Material nomi (o‘zbekcha)" name="title_uz" />
          <details className="rounded-lg border border-slate-800 p-3">
            <summary className="cursor-pointer text-xs font-medium text-slate-400">Ruscha yoki inglizcha nom</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field label="Nomi (RU)" name="title_ru" />
              <Field label="Nomi (EN)" name="title_en" />
            </div>
          </details>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label="Fayl havolasi (URL)" name="file_url" placeholder="https://.../fayl.pdf" />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="file_type">Turi</Label>
              <select
                id="file_type"
                name="file_type"
                defaultValue="pdf"
                className="h-10 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <option value="pdf">PDF</option>
                <option value="pptx">PPTX (taqdimot)</option>
                <option value="doc">Word hujjat</option>
                <option value="image">Rasm</option>
                <option value="link">Havola</option>
              </select>
            </div>
          </div>
          <Button type="submit" variant="outline">
            Qo&apos;shish
          </Button>
        </form>
      </details>

      <h2 className="mt-12 text-xl font-semibold text-white">Test savollari</h2>
      <p className="mt-1 text-sm text-slate-500">
        Agar savollar mavjud bo&apos;lsa, keyingi darsga o&apos;tish uchun student testdan
        muvaffaqiyatli o&apos;tishi shart bo&apos;ladi.
      </p>

      <div className="mt-4 space-y-3">
        {(questions ?? []).map((q, qi) => (
          <div key={q.id} className="rounded-lg border border-slate-800 p-4 text-sm">
            <div className="flex items-start justify-between gap-4">
              <p className="text-white">
                {qi + 1}. {q.question_uz}
              </p>
              <ConfirmDeleteForm
                action={deleteQuizQuestion.bind(null, q.id, lessonId)}
                message="Test savolini o'chirishni tasdiqlaysizmi?"
              >
                <button type="submit" className="shrink-0 text-red-400 hover:underline">
                  O&apos;chirish
                </button>
              </ConfirmDeleteForm>
            </div>
            <ul className="mt-2 space-y-1 text-slate-400">
              {q.options_uz.map((option, oi) => (
                <li key={oi} className={oi === q.correct_index ? "text-emerald-400" : undefined}>
                  {oi === q.correct_index ? "✓ " : "· "}
                  {option}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <details className="mt-6 rounded-lg border border-slate-800 p-4">
        <summary className="cursor-pointer text-sm font-medium text-amber-400">
          + Yangi savol qo&apos;shish
        </summary>
        <form action={addQuizQuestionWithId} className="mt-4 max-w-2xl space-y-4">
          <Field label="Savol (o‘zbekcha)" name="question_uz" />
          <Field label="Variantlar (o‘zbekcha, har biri yangi qatorda)" name="options_uz" textarea />
          <details className="rounded-lg border border-slate-800 p-3">
            <summary className="cursor-pointer text-xs font-medium text-slate-400">Ruscha yoki inglizcha tarjimalar</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field label="Savol (RU)" name="question_ru" />
              <Field label="Savol (EN)" name="question_en" />
              <Field label="Variantlar (RU, har biri yangi qatorda)" name="options_ru" textarea />
              <Field label="Variantlar (EN, har biri yangi qatorda)" name="options_en" textarea />
            </div>
          </details>
          <Field
            label="To'g'ri javob raqami (0 dan boshlab)"
            name="correct_index"
            type="number"
            defaultValue="0"
          />
          <Button type="submit" variant="outline">
            Qo&apos;shish
          </Button>
        </form>
      </details>
    </div>
  );
}

function Field({
  label,
  name,
  defaultValue,
  type = "text",
  textarea = false,
  placeholder,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  type?: string;
  textarea?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      {textarea ? (
        <textarea
          id={name}
          name={name}
          defaultValue={defaultValue}
          rows={3}
          placeholder={placeholder}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        />
      ) : (
        <Input id={name} name={name} type={type} defaultValue={defaultValue} placeholder={placeholder} />
      )}
    </div>
  );
}
