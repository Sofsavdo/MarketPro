"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { LogoutButton } from "@/components/layout/logout-button";

export function MobileNav({
  navLinks,
  isLoggedIn,
  isAdmin,
  showLive,
  labels,
  liveLabel,
  accessibilityLabels,
}: {
  navLinks: { href: "/courses" | "/pricing" | "/about"; label: string }[];
  isLoggedIn: boolean;
  isAdmin: boolean;
  showLive: boolean;
  labels: { dashboard: string; login: string; register: string; logout: string };
  liveLabel: string;
  accessibilityLabels: { menu: string; close: string; navigation: string };
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <>
      <button
        aria-label={open ? accessibilityLabels.close : accessibilityLabels.menu}
        aria-expanded={open}
        aria-controls="mobile-navigation"
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className="rounded-xl border border-white/10 p-2 text-slate-300 transition-colors hover:border-amber-300/30 hover:bg-white/[0.05] hover:text-white"
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      {open &&
        // Rendered via portal, not inline: the header uses `backdrop-blur`,
        // and in Chromium `backdrop-filter` establishes a containing block
        // for `position: fixed` descendants — so a fixed overlay nested
        // inside it gets sized relative to the ~64px header box instead of
        // the viewport. Escaping to document.body sidesteps that entirely.
        createPortal(
          <div id="mobile-navigation" role="dialog" aria-modal="true" aria-label={accessibilityLabels.navigation} className="fixed inset-x-0 top-[72px] bottom-0 z-40 overflow-y-auto border-t border-white/[0.06] bg-slate-950/98 px-4 py-8 backdrop-blur-xl">
            <nav className="flex flex-col gap-5 text-lg text-slate-200">
              {navLinks.map((link) => (
                <Link key={link.href} href={link.href} onClick={() => setOpen(false)}>
                  {link.label}
                </Link>
              ))}
              {isLoggedIn && showLive && (
                <Link href="/live" onClick={() => setOpen(false)}>
                  {liveLabel}
                </Link>
              )}
              {isAdmin && (
                <Link href="/admin" onClick={() => setOpen(false)}>
                  Admin
                </Link>
              )}
            </nav>

            <div className="mt-8 flex flex-col gap-3 border-t border-slate-800 pt-8">
              {isLoggedIn ? (
                <>
                  <Button asChild variant="outline">
                    <Link href="/dashboard" onClick={() => setOpen(false)}>
                      {labels.dashboard}
                    </Link>
                  </Button>
                  <LogoutButton label={labels.logout} />
                </>
              ) : (
                <>
                  <Button asChild variant="outline">
                    <Link href="/login" onClick={() => setOpen(false)}>
                      {labels.login}
                    </Link>
                  </Button>
                  <Button asChild>
                    <Link href="/register" onClick={() => setOpen(false)}>
                      {labels.register}
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
