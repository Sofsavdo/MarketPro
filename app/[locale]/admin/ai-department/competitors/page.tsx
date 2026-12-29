import { listCompetitorsWithNotes } from "@/lib/ai-department/data-actions";
import { Badge } from "@/components/ui/badge";

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

export default async function CompetitorsPage() {
  const competitors = await listCompetitorsWithNotes();

  if (competitors.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        Hozircha raqib yo‘q. AI yordamchidan yangi raqib yoki bozor tahlilini manbalari bilan so‘rang.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-slate-500">Har bir raqib uchun so‘nggi 2 ta qayd ko‘rsatiladi. 30 kundan eski qaydlar AI javobida joriy fakt sifatida ishlatilmaydi.</p>
      {competitors.map((competitor) => {
        const latest = competitor.notes[0];
        const isFresh = Boolean(latest && Date.now() - new Date(latest.retrieved_at).getTime() <= THIRTY_DAYS);

        return (
          <article key={competitor.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 break-words text-base font-semibold text-white">{competitor.name}</h2>
              <Badge variant="outline">{competitor.category}</Badge>
              <span className={`rounded-full px-2 py-0.5 text-[11px] ${isFresh ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-200"}`}>
                {isFresh ? "30 kun ichida tekshirilgan" : "Qayta tekshirish kerak"}
              </span>
              {competitor.handle_or_url && (
                <a href={competitor.handle_or_url} target="_blank" rel="noreferrer" className="min-w-0 text-xs break-all text-amber-400">
                  Manbani ochish
                </a>
              )}
            </div>
            {competitor.positioning && (
              <p className="mt-2 text-sm whitespace-pre-wrap break-words text-slate-400">
                <span className="text-slate-500">Boshlang‘ich profil:</span> {competitor.positioning}
              </p>
            )}
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-800 pt-3">
              {competitor.notes.length === 0 ? (
                <p className="text-xs text-slate-500">Hali tekshirilgan tahlil yo‘q. Bu profilning o‘zi joriy bozor fakti hisoblanmaydi.</p>
              ) : (
                competitor.notes.map((note) => (
                  <div key={note.id} className="text-sm text-slate-300">
                    <p className="whitespace-pre-wrap break-words">{note.summary}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Tekshirilgan sana: {new Date(note.retrieved_at).toLocaleDateString("uz-UZ")}
                      {note.source_url && (
                        <>
                          {" · "}
                          <a href={note.source_url} target="_blank" rel="noreferrer" className="text-amber-500">Manba</a>
                        </>
                      )}
                    </p>
                  </div>
                ))
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
