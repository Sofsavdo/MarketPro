"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BadgePercent, Clock3, Flame } from "lucide-react";
import { formatSom } from "@/lib/utils";
import type { Locale } from "@/i18n/routing";
import type { FirstVisitOfferSnapshot } from "@/lib/offers/first-visit-config";

const INITIAL_OFFER: FirstVisitOfferSnapshot = {
  status: "loading",
  courseId: null,
  salePrice: 299_000,
  regularPrice: 699_000,
  remainingSeconds: 0,
};
const INACTIVE_OFFER: FirstVisitOfferSnapshot = { ...INITIAL_OFFER, status: "unavailable" };

const OfferContext = createContext<FirstVisitOfferSnapshot>(INITIAL_OFFER);

export function FirstVisitOfferProvider({ children }: { children: React.ReactNode }) {
  const [offer, setOffer] = useState(INITIAL_OFFER);
  const lastCheckedAt = useRef(0);
  const pathname = usePathname();
  // The offer is only displayed on marketing and course detail pages. Keeping
  // its auth listener and polling off account, lesson, and policy pages avoids
  // an extra authenticated Supabase client and API request on those routes.
  const offerEnabled = /^\/(?:uz|ru|en)(?:\/courses(?:\/[^/]+)?)?\/?$/.test(pathname);

  useEffect(() => {
    if (!offerEnabled) return;

    let cancelled = false;
    let intervalId: number | undefined;
    let requestSequence = 0;
    let unsubscribeAuth: (() => void) | undefined;

    async function loadOffer(force = false) {
      const now = performance.now();
      if (!force && now - lastCheckedAt.current < 15_000) return;
      lastCheckedAt.current = now;
      const sequence = ++requestSequence;

      try {
        const response = await fetch("/api/offers/welcome", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
        });
        const data = await response.json();
        if (!response.ok || cancelled || sequence !== requestSequence) throw new Error("offer_unavailable");

        const snapshot: FirstVisitOfferSnapshot = {
          status: data.status,
          courseId: data.courseId,
          salePrice: data.salePrice,
          regularPrice: data.regularPrice,
          remainingSeconds: data.remainingSeconds ?? 0,
        };
        if (intervalId !== undefined) window.clearInterval(intervalId);
        intervalId = undefined;
        if (snapshot.status !== "active" || !Number.isFinite(data.expiresAt) || !Number.isFinite(data.serverNow)) {
          setOffer(snapshot);
          return;
        }

        const deadline = performance.now() + Math.max(0, data.expiresAt - data.serverNow);
        const updateCountdown = () => {
          const remainingSeconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
          setOffer((current) => ({
            ...current,
            status: remainingSeconds > 0 ? "active" : "expired",
            remainingSeconds,
          }));
          if (remainingSeconds === 0 && intervalId !== undefined) window.clearInterval(intervalId);
        };
        setOffer({ ...snapshot, remainingSeconds: Math.max(0, Math.ceil((deadline - performance.now()) / 1000)) });
        intervalId = window.setInterval(updateCountdown, 1000);
        updateCountdown();
      } catch {
        if (!cancelled && sequence === requestSequence) {
          if (intervalId !== undefined) window.clearInterval(intervalId);
          intervalId = undefined;
          setOffer({ ...INITIAL_OFFER, status: "unavailable" });
        }
      }
    }

    void loadOffer(true);

    // This SDK is needed only on offer pages; split it out of the shared
    // marketing/student bundle so login and lesson routes avoid loading it.
    void import("@/lib/supabase/client").then(({ createClient }) => {
      if (cancelled) return;
      const supabase = createClient();
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT") void loadOffer(true);
      });
      unsubscribeAuth = () => subscription.unsubscribe();
    }).catch(() => {});
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") void loadOffer();
    };
    window.addEventListener("focus", refreshOnReturn);
    document.addEventListener("visibilitychange", refreshOnReturn);

    return () => {
      cancelled = true;
      unsubscribeAuth?.();
      window.removeEventListener("focus", refreshOnReturn);
      document.removeEventListener("visibilitychange", refreshOnReturn);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [offerEnabled]);

  return <OfferContext.Provider value={offerEnabled ? offer : INACTIVE_OFFER}>{children}</OfferContext.Provider>;
}

export function useFirstVisitOffer() {
  return useContext(OfferContext);
}

/** Compact price for the mobile sticky buy bar; keep it in sync with the offer card. */
export function WelcomeOfferAmount({
  courseId,
  regularPrice,
  locale,
  className,
}: {
  courseId: string;
  regularPrice: number;
  locale: Locale;
  className?: string;
}) {
  const offer = useFirstVisitOffer();
  const isActive =
    offer.status === "active" &&
    offer.courseId === courseId &&
    offer.regularPrice === regularPrice;

  return <span className={className}>{formatSom(isActive ? offer.salePrice : regularPrice, locale)}</span>;
}

export function WelcomeOfferPrice({
  courseId,
  regularPrice,
  locale,
  showCountdown = false,
  tone = "light",
  layout = "card",
  className,
}: {
  courseId: string;
  regularPrice: number;
  locale: Locale;
  showCountdown?: boolean;
  tone?: "light" | "dark";
  layout?: "card" | "hero";
  className?: string;
}) {
  const offer = useFirstVisitOffer();
  const isActive =
    offer.status === "active" &&
    offer.courseId === courseId &&
    offer.regularPrice === regularPrice;
  const discountPercent = Math.round(((regularPrice - offer.salePrice) / regularPrice) * 100);

  if (showCountdown && layout === "hero") {
    return (
      <div aria-label={isActive ? "Birinchi tashrif taklifi" : "Kurs narxi"} className={`min-w-0 ${className ?? ""}`}>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-[1.7rem] font-extrabold leading-none tracking-[-0.055em] text-white sm:text-3xl">
            {formatSom(isActive ? offer.salePrice : regularPrice, locale)}
          </span>
          {isActive && (
            <span className="text-xs font-semibold text-slate-400 line-through decoration-lime-300 decoration-2">
              {formatSom(regularPrice, locale)}
            </span>
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-4 sm:text-xs">
          <span className="font-medium text-slate-300">Bir martalik to‘lov</span>
          {isActive && (
            <span className="inline-flex items-center gap-1 rounded-md bg-lime-300/15 px-1.5 py-0.5 font-semibold text-lime-200">
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              {formatCountdown(offer.remainingSeconds)}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (showCountdown && !isActive) {
    return (
      <section
        aria-label="Kurs narxi"
        className={`w-full min-w-0 rounded-2xl border border-lime-200/20 bg-gradient-to-br from-lime-300/[0.14] via-slate-800/90 to-slate-900 p-4 shadow-lg shadow-black/10 sm:p-5 ${className ?? ""}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex min-h-7 items-center rounded-full border border-lime-200/25 bg-lime-200/10 px-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-lime-200 sm:text-xs">
            Kurs narxi
          </span>
          <span className="text-xs font-medium text-slate-300">Bir martalik to‘lov</span>
        </div>
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-300">Start tarifi</p>
        <p className="mt-1 text-4xl font-black leading-none tracking-[-0.05em] text-white sm:text-5xl">
          {formatSom(regularPrice, locale)}
        </p>
        <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-5 text-slate-300 sm:text-sm">
          To‘lov tasdiqlangach, mavjud darslar o‘quvchi kabinetingizda ochiladi.
        </p>
      </section>
    );
  }

  if (!isActive) {
    return <span className={className}>{formatSom(regularPrice, locale)}</span>;
  }

  const textColor = tone === "dark" ? "text-white" : "text-slate-950";

  if (showCountdown) {
    return (
      <section
        aria-label="Birinchi tashrif taklifi"
        className={`w-full min-w-0 rounded-2xl border border-lime-200/20 bg-gradient-to-br from-lime-300/[0.14] via-slate-800/90 to-slate-900 p-4 shadow-lg shadow-black/10 sm:p-5 ${className ?? ""}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-lime-200/25 bg-lime-200/10 px-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-lime-200 sm:text-xs">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" /> Birinchi tashrif taklifi
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-lime-300 px-2.5 py-1 text-xs font-extrabold text-slate-950 shadow-sm">
            <BadgePercent className="h-3.5 w-3.5" aria-hidden="true" /> −{discountPercent}%
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-1">
          <span className="text-4xl font-black leading-none tracking-[-0.055em] text-white sm:text-5xl">
            {formatSom(offer.salePrice, locale)}
          </span>
          <span className="pb-0.5 text-sm font-semibold text-slate-300 line-through decoration-lime-300 decoration-2 sm:text-base">
            {formatSom(regularPrice, locale)}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-100 sm:text-sm">
            <Clock3 className="h-4 w-4" aria-hidden="true" /> Taklif tugashiga
          </span>
          <span
            aria-label={`${formatCountdown(offer.remainingSeconds)} qoldi`}
            className="rounded-lg border border-lime-200/25 bg-slate-950/65 px-2.5 py-1 font-mono text-2xl font-bold tabular-nums tracking-[0.04em] text-lime-200 shadow-inner sm:px-3 sm:text-3xl"
          >
            {formatCountdown(offer.remainingSeconds)}
          </span>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-300 sm:text-sm">
          Vaqt tugagach, kurs narxi <span className="font-bold text-white">{formatSom(regularPrice, locale)}</span> bo‘ladi.
        </p>
      </section>
    );
  }

  return (
    <span className={`inline-flex min-w-0 flex-col gap-1 ${className ?? ""}`}>
      <span className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 ${textColor}`}>
        <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">{formatSom(offer.salePrice, locale)}</span>
        <span className={`text-base font-semibold line-through decoration-rose-400 decoration-2 ${tone === "dark" ? "text-slate-300" : "text-slate-500"}`}>
          {formatSom(regularPrice, locale)}
        </span>
        <span className="rounded-full bg-rose-500 px-2.5 py-1 text-xs font-extrabold text-white shadow-sm">
          −{discountPercent}%
        </span>
      </span>
    </span>
  );
}

export function formatCountdown(totalSeconds: number) {
  const seconds = Math.max(0, totalSeconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours, minutes, remainder].map((value) => String(value).padStart(2, "0")).join(":");
}
