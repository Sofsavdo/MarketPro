import { listReports } from "@/lib/ai-department/data-actions";
import { Badge } from "@/components/ui/badge";

const PERIOD_LABELS: Record<string, string> = { weekly: "Haftalik", monthly: "Oylik" };

export default async function ReportsPage() {
  const reports = await listReports();

  if (reports.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        Hozircha hisobot yo&apos;q. Chat&apos;da &quot;Oxirgi 30 kunni analiz qil&quot; yoki &quot;Haftalik
        hisobot tuz&quot; deb so&apos;rang.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-slate-500">So‘nggi 12 ta hisobot. Eski yozuvlar bazada saqlanadi, lekin asosiy ko‘rinishni to‘ldirmaydi.</p>
      {reports.map((r) => {
        const content = r.content as {
          summary?: string;
          stop?: string | null;
          start?: string | null;
          continue_doing?: string | null;
        };
        return (
          <article key={r.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center gap-2">
              <Badge variant="outline">{PERIOD_LABELS[r.period] ?? r.period}</Badge>
              <span className="text-xs text-slate-500">
                {r.period_start} — {r.period_end}
              </span>
            </div>
            {content.summary && (
              <p className="mt-2 line-clamp-3 text-sm whitespace-pre-wrap break-words text-slate-300">{content.summary}</p>
            )}
            <details className="mt-3 border-t border-slate-800 pt-3">
              <summary className="cursor-pointer text-xs font-medium text-amber-400">To‘liq tavsiyalarni ochish</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {content.stop && (
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-red-400">To‘xtatish</p>
                    <p className="mt-1 text-xs whitespace-pre-wrap break-words text-slate-400">{content.stop}</p>
                  </div>
                )}
                {content.start && (
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-emerald-400">Boshlash</p>
                    <p className="mt-1 text-xs whitespace-pre-wrap break-words text-slate-400">{content.start}</p>
                  </div>
                )}
                {content.continue_doing && (
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-amber-400">Davom ettirish</p>
                    <p className="mt-1 text-xs whitespace-pre-wrap break-words text-slate-400">{content.continue_doing}</p>
                  </div>
                )}
              </div>
            </details>
          </article>
        );
      })}
    </div>
  );
}
