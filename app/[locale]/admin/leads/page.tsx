import { createAdminClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { formatDateTime } from "@/lib/utils";
import { addOperatorCallNote } from "@/lib/lms/admin-actions";

const PAGE_SIZE = 25;

export default async function AdminLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const admin = await createAdminClient();

  const { data: profiles, count: totalStudents } = await admin
    .from("profiles")
    .select("id, full_name, phone, created_at", { count: "exact" })
    .eq("role", "student")
    .order("created_at", { ascending: false })
    .range(from, to);

  const profileIds = (profiles ?? []).map((profile) => profile.id);
  const [enrollmentResult, callLogResult] = await Promise.all([
    profileIds.length
      ? admin.from("enrollments").select("user_id").in("user_id", profileIds)
      : Promise.resolve({ data: [] }),
    profileIds.length
      ? admin
          .from("operator_call_logs")
          .select("id, user_id, note, created_at")
          .in("user_id", profileIds)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [] }),
  ]);

  const enrollmentCountByUser = new Map<string, number>();
  for (const enrollment of enrollmentResult.data ?? []) {
    enrollmentCountByUser.set(enrollment.user_id, (enrollmentCountByUser.get(enrollment.user_id) ?? 0) + 1);
  }
  const logsByUser = new Map<string, Array<{ id: string; user_id: string; note: string; created_at: string }>>();
  for (const log of callLogResult.data ?? []) {
    const list = logsByUser.get(log.user_id) ?? [];
    list.push(log);
    logsByUser.set(log.user_id, list);
  }

  const totalPages = Math.max(1, Math.ceil((totalStudents ?? 0) / PAGE_SIZE));

  return (
    <div>
      <h1 className="text-2xl font-bold text-white">O‘quvchilar</h1>
      <p className="mt-1 text-sm text-slate-500">Ro‘yxatdan o‘tgan o‘quvchilar, kursga kirish holati va aloqa qaydlari.</p>

      <div className="mt-6 space-y-3">
        {(profiles ?? []).map((profile) => {
          const enrollmentCount = enrollmentCountByUser.get(profile.id) ?? 0;
          const logs = logsByUser.get(profile.id) ?? [];

          return (
            <details key={profile.id} className="rounded-xl border border-slate-800 bg-slate-900/30 p-4">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-medium text-white">{profile.full_name || "Ism kiritilmagan"}</p>
                  <p className="mt-1 text-xs text-slate-500">{profile.phone || "Telefon raqami yo‘q"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={enrollmentCount ? "default" : "outline"}>
                    {enrollmentCount ? `${enrollmentCount} ta kursga kirish` : "Kursga kirish yo‘q"}
                  </Badge>
                  <span className="text-xs text-slate-500">{formatDateTime(profile.created_at)}</span>
                </div>
              </summary>

              <div className="mt-4 space-y-4 border-t border-slate-800 pt-4">
                <section>
                  <h2 className="text-sm font-semibold text-white">Aloqa qaydlari</h2>
                  <div className="mt-2 space-y-2">
                    {logs.map((log) => (
                      <div key={log.id} className="rounded-lg bg-slate-900/60 p-3 text-sm">
                        <p className="whitespace-pre-wrap text-slate-200">{log.note}</p>
                        <p className="mt-1 text-xs text-slate-500">{formatDateTime(log.created_at)}</p>
                      </div>
                    ))}
                    {!logs.length && <p className="text-xs text-slate-500">Hozircha qayd yo‘q.</p>}
                  </div>
                  <form action={addOperatorCallNote.bind(null, profile.id)} className="mt-3 flex flex-wrap gap-2">
                    <input
                      name="note"
                      required
                      placeholder="Mijoz bilan aloqa haqida qisqa qayd..."
                      className="min-w-[240px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    />
                    <Button type="submit" variant="outline" size="sm">Qayd qo‘shish</Button>
                  </form>
                </section>
              </div>
            </details>
          );
        })}
        {!profiles?.length && <p className="text-sm text-slate-500">Hozircha o‘quvchilar yo‘q.</p>}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between text-sm">
          {page > 1 ? <Button asChild variant="outline" size="sm"><Link href={`/admin/leads?page=${page - 1}`}>← Oldingi</Link></Button> : <span />}
          <span className="text-slate-500">Sahifa {page} / {totalPages}</span>
          {page < totalPages ? <Button asChild variant="outline" size="sm"><Link href={`/admin/leads?page=${page + 1}`}>Keyingi →</Link></Button> : <span />}
        </div>
      )}
    </div>
  );
}
