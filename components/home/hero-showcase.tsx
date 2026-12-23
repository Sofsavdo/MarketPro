import Image from "next/image";
import { ArrowUpRight, BookOpen, Check, Play, Sparkles } from "lucide-react";

export function HeroShowcase({
  courseTitle,
  courseDescription,
  imageUrl,
  labels,
}: {
  courseTitle: string;
  courseDescription: string;
  imageUrl?: string | null;
  labels: {
    online: string;
    course: string;
    progress: string;
    video: string;
    practice: string;
    tagline: string;
    learning: string;
    nextStep: string;
  };
}) {
  return (
    <div className="hero-showcase relative mx-auto w-full max-w-[600px]">
      <div className="hero-art-card relative overflow-hidden rounded-[28px] border border-white/10 p-4 shadow-2xl sm:p-5">
        <div className="relative flex items-center justify-between gap-3 px-1 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400 text-xs font-black text-slate-950">I</span>
            <div>
              <p className="text-[11px] font-bold tracking-[0.16em] text-white uppercase">Izdosh Academy</p>
              <p className="mt-0.5 text-[10px] text-slate-400">{labels.tagline}</p>
            </div>
          </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/15 bg-emerald-300/[0.08] px-2.5 py-1 text-[10px] font-medium text-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              {labels.online}
          </span>
        </div>

        <div className="group relative aspect-[1.24/1] overflow-hidden rounded-2xl border border-white/10 bg-slate-900 sm:aspect-[1.45/1]">
          {imageUrl ? (
            <Image src={imageUrl} alt="" fill sizes="(min-width: 1280px) 560px, 92vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.035]" />
          ) : (
            <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_68%_24%,rgba(223,199,129,.30),transparent_34%),radial-gradient(ellipse_at_24%_80%,rgba(43,122,116,.32),transparent_42%),linear-gradient(135deg,#1c2e48,#0d1a2e_62%,#28334b)]">
              <div className="absolute -right-8 top-8 h-48 w-48 rounded-full border border-amber-100/10 sm:h-64 sm:w-64" />
              <div className="absolute -right-1 top-16 h-36 w-36 rounded-full border border-amber-100/10 sm:h-48 sm:w-48" />
              <div className="absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-slate-950/70 to-transparent" />
              <Sparkles className="absolute right-[22%] top-[20%] h-7 w-7 text-amber-200/80" />
              <div className="absolute bottom-5 left-5 right-5 sm:bottom-7 sm:left-7">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/30 px-3 py-1.5 text-[10px] font-medium text-white/90 backdrop-blur-md">
                  <BookOpen className="h-3.5 w-3.5 text-amber-200" />
                  {labels.practice}
                </span>
              </div>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/5" />
          <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 sm:inset-x-6 sm:bottom-6">
            <div className="min-w-0">
              <p className="mb-1 text-[10px] font-semibold tracking-[0.15em] text-amber-200 uppercase">{labels.course}</p>
              <h2 className="line-clamp-2 text-xl font-bold leading-tight tracking-tight text-white sm:text-2xl">{courseTitle}</h2>
            </div>
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-md">
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            </span>
          </div>
        </div>

        <div className="grid gap-3 pt-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:pt-4">
          <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[10px] font-medium tracking-[0.13em] text-slate-400 uppercase">{labels.progress}</p>
                <p className="mt-1 line-clamp-1 text-sm font-semibold text-white">{courseDescription}</p>
              </div>
              <span className="shrink-0 text-xs font-semibold text-amber-200">01 / 07</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full w-[28%] rounded-full bg-gradient-to-r from-amber-300 to-amber-500" />
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
              <span>{labels.video}</span>
              <span className="inline-flex items-center gap-1 text-emerald-300"><Check className="h-3 w-3" /> {labels.practice}</span>
            </div>
          </div>
          <span className="hidden h-12 w-12 items-center justify-center rounded-2xl border border-amber-200/15 bg-amber-300/[0.09] text-amber-200 sm:flex">
            <ArrowUpRight className="h-5 w-5" />
          </span>
        </div>
      </div>
      <div className="absolute -left-3 top-[28%] hidden -translate-x-1/4 rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3 shadow-xl backdrop-blur-xl sm:block lg:-left-8">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-300/10 text-emerald-200"><Check className="h-4 w-4" /></span>
          <div><p className="text-[10px] text-slate-400">{labels.learning}</p><p className="mt-0.5 text-xs font-semibold text-white">{labels.nextStep}</p></div>
        </div>
      </div>
    </div>
  );
}
