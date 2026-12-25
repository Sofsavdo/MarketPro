"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutGrid,
  Radio,
  BarChart3,
  Users,
  Wallet,
  CalendarClock,
  ListPlus,
  Tag,
  Star,
  MonitorSmartphone,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react";

const NAV_GROUPS = [
  {
    label: "Kontent",
    items: [
      { href: "/admin", label: "Kurslar", icon: LayoutGrid },
      { href: "/admin/landing", label: "Landing", icon: MonitorSmartphone },
      { href: "/admin/live-sessions", label: "Jonli darslar", icon: Radio },
      { href: "/admin/launch-settings", label: "Sotuv sozlamalari", icon: SlidersHorizontal },
    ],
  },
  {
    label: "Savdo",
    items: [
      { href: "/admin/analytics", label: "Statistika", icon: BarChart3 },
      { href: "/admin/leads", label: "Mijozlar (CRM)", icon: Users },
      { href: "/admin/payments", label: "To'lovlar", icon: Wallet },
      { href: "/admin/installments", label: "Muddatli to'lovlar", icon: CalendarClock },
    ],
  },
  {
    label: "Boshqa",
    items: [
      { href: "/admin/waitlist", label: "Kutish ro'yxati", icon: ListPlus },
      { href: "/admin/promo-codes", label: "Promo-kodlar", icon: Tag },
      { href: "/admin/reviews", label: "Sharhlar", icon: Star },
    ],
  },
  {
    label: "AI",
    items: [{ href: "/admin/ai-department", label: "AI Department", icon: Sparkles }],
  },
] as const;

type NavItem = { href: string; label: string; icon: (typeof NAV_GROUPS)[number]["items"][number]["icon"] };
const FLAT_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items as readonly NavItem[]);

/**
 * A course/lesson editor page (/admin/courses/[id], /admin/lessons/[id])
 * still counts as the "Kurslar" section — only an exact match on every
 * other item would otherwise leave the nav showing no active tab there.
 */
function isActive(pathname: string, href: string) {
  if (href === "/admin") {
    return pathname === "/admin" || pathname.startsWith("/admin/courses") || pathname.startsWith("/admin/lessons");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav() {
  const pathname = usePathname();
  const router = useRouter();
  const activeItem = FLAT_ITEMS.find((item) => isActive(pathname, item.href));

  return (
    <nav aria-label="Admin bo‘limlari" className="admin-navigation">
      <div className="admin-navigation-mobile">
        <label className="sr-only" htmlFor="admin-section">Admin bo‘limiga o‘tish</label>
        <select
          id="admin-section"
          value={activeItem?.href ?? ""}
          onChange={(e) => router.push(e.target.value as never)}
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white"
        >
          {NAV_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.items.map((item) => (
                <option key={item.href} value={item.href}>{item.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="admin-navigation-desktop space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase">
              {group.label}
            </p>
            <div className="mt-2 space-y-1">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors",
                      active
                        ? "bg-amber-400 text-slate-950 shadow-lg shadow-amber-950/20"
                        : "text-slate-400 hover:bg-white/[0.06] hover:text-white",
                    )}
                  >
                    <item.icon className={cn("h-4 w-4 shrink-0", active ? "text-slate-950" : "text-slate-500 group-hover:text-amber-300")} />
                    <span className="min-w-0 flex-1">{item.label}</span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </nav>
  );
}
