"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { LogoutButton } from "@/components/layout/logout-button";
import { MobileNav } from "@/components/layout/mobile-nav";

type Labels = {
  live: string;
  dashboard: string;
  login: string;
  register: string;
  logout: string;
  menu?: string;
  close?: string;
  navigation?: string;
  courses?: string;
  pricing?: string;
  about?: string;
};

const HeaderAuthContext = createContext<{ userId: string | null; isAdmin: boolean }>({ userId: null, isAdmin: false });

export function HeaderAuthProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [adminUserId, setAdminUserId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    // Keep the Supabase browser SDK out of the initial shared header chunk.
    // It is only needed after hydration to reveal account-specific controls.
    void import("@/lib/supabase/client").then(({ createClient }) => {
      if (!active) return;
      const supabase = createClient();
      void supabase.auth.getSession().then(({ data: { session } }) => {
        if (active) setUserId(session?.user.id ?? null);
      });
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        if (active) setUserId(session?.user.id ?? null);
      });
      unsubscribe = () => subscription.unsubscribe();
    }).catch(() => {
      if (active) setUserId(null);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void import("@/lib/supabase/client").then(({ createClient }) => {
      if (!active) return;
      void createClient().from("profiles").select("role").eq("id", userId).maybeSingle().then(({ data: profile }) => {
        if (active && profile?.role === "admin") setAdminUserId(userId);
      });
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [userId]);

  return <HeaderAuthContext.Provider value={{ userId, isAdmin: Boolean(userId && adminUserId === userId) }}>{children}</HeaderAuthContext.Provider>;
}

/**
 * Auth-aware header controls are intentionally client-side. The marketing
 * pages can then be statically rendered and served from ISR without waiting
 * for a per-request Supabase session/profile lookup just to draw the header.
 */
export function HeaderAuth({ variant, labels, showLive = true, showPricing = true }: { variant: "desktop" | "actions" | "mobile"; labels: Labels; showLive?: boolean; showPricing?: boolean }) {
  const { userId, isAdmin } = useContext(HeaderAuthContext);

  if (variant === "desktop") {
    return userId ? (
      <>
        {showLive && <Link href="/live" className="hover:text-white">{labels.live}</Link>}
        {isAdmin && <Link href="/admin" className="hover:text-white">Admin</Link>}
      </>
    ) : null;
  }

  if (variant === "actions") {
    return userId ? (
      <>
        <Button asChild variant="ghost" size="sm"><Link href="/dashboard">{labels.dashboard}</Link></Button>
        <LogoutButton label={labels.logout} />
      </>
    ) : (
      <div className="flex items-center gap-1.5">
        <Button asChild variant="ghost" size="sm"><Link href="/login">{labels.login}</Link></Button>
        <Button asChild size="sm" className="hidden sm:inline-flex"><Link href="/register">{labels.register}</Link></Button>
      </div>
    );
  }

  return (
    <MobileNav
      navLinks={[
        { href: "/courses", label: labels.courses ?? "Courses" },
        ...(showPricing ? [{ href: "/pricing" as const, label: labels.pricing ?? "Pricing" }] : []),
      ]}
      isLoggedIn={!!userId}
      isAdmin={isAdmin}
      showLive={showLive}
      liveLabel={labels.live}
      accessibilityLabels={{ menu: labels.menu ?? "Open menu", close: labels.close ?? "Close menu", navigation: labels.navigation ?? "Navigation" }}
      labels={{ dashboard: labels.dashboard, login: labels.login, register: labels.register, logout: labels.logout }}
    />
  );
}
