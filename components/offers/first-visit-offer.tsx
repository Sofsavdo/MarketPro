"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { formatSom } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import type { Locale } from "@/i18n/routing";
import type { FirstVisitOfferSnapshot } from "@/lib/offers/first-visit-config";

const INITIAL_OFFER: FirstVisitOfferSnapshot = {
  status: "loading",
  courseId: null,
  salePrice: 299_000,
  regularPrice: 699_000,
  remainingSeconds: 0,
};

const OfferContext = createContext<FirstVisitOfferSnapshot>(INITIAL_OFFER);

export function FirstVisitOfferProvider({ children }: { children: React.ReactNode }) {
  const [offer, setOffer] = useState(INITIAL_OFFER);
  const lastCheckedAt = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let intervalId: number | undefined;
    let requestSequence = 0;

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

    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void loadOffer(true);
    });
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") void loadOffer();
    };
    window.addEventListener("focus", refreshOnReturn);
    document.addEventListener("visibilitychange", refreshOnReturn);

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      window.removeEventListener("focus", refreshOnReturn);
      document.removeEventListener("visibilitychange", refreshOnReturn);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, []);

  return <OfferContext.Provider value={offer}>{children}</OfferContext.Provider>;
}

export function useFirstVisitOffer() {
  return useContext(OfferContext);
}

export function WelcomeOfferPrice({
  courseId,
  regularPrice,
  locale,
  showCountdown = false,
  tone = "light",
  className,
}: {
  courseId: string;
  regularPrice: number;
  locale: Locale;
  showCountdown?: boolean;
  tone?: "light" | "dark";
  className?: string;
}) {
  const offer = useFirstVisitOffer();
  const isActive =
    offer.status === "active" &&
    offer.courseId === courseId &&
    offer.regularPrice === regularPrice;

  if (!isActive) {
    return <span className={className}>{formatSom(regularPrice, locale)}</span>;
  }

  const discountPercent = Math.round(((regularPrice - offer.salePrice) / regularPrice) * 100);
  const textColor = tone === "dark" ? "text-white" : "text-slate-950";

  return (
    <span className={`inline-flex min-w-0 flex-col gap-1 ${className ?? ""}`}>
      <span className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 ${textColor}`}>
        <span className="text-2xl font-bold tracking-tight">{formatSom(offer.salePrice, locale)}</span>
        <span className={`text-sm font-medium line-through ${tone === "dark" ? "text-slate-400" : "text-slate-500"}`}>
          {formatSom(regularPrice, locale)}
        </span>
        <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-bold text-slate-950">
          −{discountPercent}%
        </span>
      </span>
      {showCountdown && (
        <span className={`text-xs font-medium ${tone === "dark" ? "text-amber-200" : "text-amber-800"}`}>
          Birinchi tashrif taklifi · {formatCountdown(offer.remainingSeconds)} qoldi
          <span className={`block font-normal ${tone === "dark" ? "text-slate-400" : "text-slate-500"}`}>
            2 soatdan keyin {formatSom(regularPrice, locale)}
          </span>
        </span>
      )}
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
