import { createAdminClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { Star } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { approveCourseReview, deleteCourseReview } from "@/lib/lms/admin-actions";
import { ConfirmDeleteForm } from "@/components/admin/confirm-delete-form";

const PAGE_SIZE = 25;

function StarRow({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          width={14}
          height={14}
          className={n <= rating ? "fill-amber-500 text-amber-500" : "text-slate-700"}
        />
      ))}
    </div>
  );
}

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const admin = await createAdminClient();

  const [pendingResult, approvedResult] = await Promise.all([
    admin
      .from("course_reviews")
      .select("id, user_id, course_id, rating, comment, status, created_at", { count: "exact" })
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .range(from, to),
    admin
      .from("course_reviews")
      .select("id, user_id, course_id, rating, comment, status, created_at", { count: "exact" })
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .range(from, to),
  ]);
  const pending = pendingResult.data ?? [];
  const approved = approvedResult.data ?? [];
  const reviews = [...pending, ...approved];
  const courseIds = [...new Set(reviews.map((review) => review.course_id))];
  const userIds = [...new Set(reviews.map((review) => review.user_id))];
  const [coursesResult, profilesResult] = await Promise.all([
    courseIds.length
      ? admin.from("courses").select("id, title_uz").in("id", courseIds)
      : Promise.resolve({ data: [] }),
    userIds.length
      ? admin.from("profiles").select("id, full_name, phone").in("id", userIds)
      : Promise.resolve({ data: [] }),
  ]);
  const courses = coursesResult.data;
  const courseById = new Map((courses ?? []).map((c) => [c.id, c.title_uz]));
  const profiles = profilesResult.data;
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  const totalPages = Math.max(
    1,
    Math.ceil(Math.max(pendingResult.count ?? 0, approvedResult.count ?? 0) / PAGE_SIZE),
  );

  return (
    <div>
      <h1 className="text-2xl font-bold text-white">Kurs sharhlari</h1>
      <p className="mt-1 text-sm text-slate-500">
        Talaba kursni 100% tugatgandan keyingina sharh qoldira oladi. Har bir sharh chop
        etilishidan oldin shu yerda tasdiqlanishi kerak.
      </p>

      <h2 className="mt-8 text-lg font-semibold text-white">
        Tasdiqlanishi kerak {(pendingResult.count ?? 0) > 0 && <Badge className="ml-2">{pendingResult.count}</Badge>}
      </h2>
      <div className="mt-4 space-y-3">
        {pending.map((r) => {
          const profile = profileById.get(r.user_id);
          return (
            <div key={r.id} className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-white">
                    {profile?.full_name ?? r.user_id.slice(0, 8)}{" "}
                    <span className="text-slate-500">— {courseById.get(r.course_id) ?? "—"}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {profile?.phone ?? "—"} · {formatDate(r.created_at)}
                  </p>
                </div>
                <StarRow rating={r.rating} />
              </div>
              {r.comment && <p className="mt-3 text-sm text-slate-300">{r.comment}</p>}
              <div className="mt-3 flex items-center gap-2">
                <form action={approveCourseReview.bind(null, r.id)}>
                  <Button type="submit" size="sm">
                    Tasdiqlash
                  </Button>
                </form>
                <ConfirmDeleteForm
                  action={deleteCourseReview.bind(null, r.id)}
                  message="Sharhni o'chirishni tasdiqlaysizmi?"
                >
                  <Button type="submit" size="sm" variant="ghost" className="text-red-400">
                    O&apos;chirish
                  </Button>
                </ConfirmDeleteForm>
              </div>
            </div>
          );
        })}
        {!pending.length && (
          <p className="text-sm text-slate-500">Hozircha tasdiq kutayotgan sharh yo&apos;q.</p>
        )}
      </div>

      <h2 className="mt-10 text-lg font-semibold text-white">Chop etilgan sharhlar</h2>
      <div className="mt-4 space-y-3">
        {approved.map((r) => {
          const profile = profileById.get(r.user_id);
          return (
            <div key={r.id} className="rounded-lg border border-slate-800 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-white">
                    {profile?.full_name ?? r.user_id.slice(0, 8)}{" "}
                    <span className="text-slate-500">— {courseById.get(r.course_id) ?? "—"}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{formatDate(r.created_at)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <StarRow rating={r.rating} />
                  <ConfirmDeleteForm
                    action={deleteCourseReview.bind(null, r.id)}
                    message="Sharhni o'chirishni tasdiqlaysizmi?"
                  >
                    <button type="submit" className="text-xs text-red-400 hover:underline">
                      O&apos;chirish
                    </button>
                  </ConfirmDeleteForm>
                </div>
              </div>
              {r.comment && <p className="mt-3 text-sm text-slate-400">{r.comment}</p>}
            </div>
          );
        })}
        {!approved.length && <p className="text-sm text-slate-500">Hozircha chop etilgan sharh yo&apos;q.</p>}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/reviews?page=${page - 1}`}>← Oldingi</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-slate-500">Sahifa {page} / {totalPages}</span>
          {page < totalPages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/reviews?page=${page + 1}`}>Keyingi →</Link>
            </Button>
          ) : (
            <span />
          )}
        </div>
      )}
    </div>
  );
}
