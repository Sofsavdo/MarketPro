"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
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

type NavItem = { href: string; label: string; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };

export function AdminNav({
  liveSessionsEnabled,
  installmentsEnabled,
  idPrefix,
}: {
  liveSessionsEnabled: boolean;
  installmentsEnabled: boolean;
  idPrefix: string;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const primaryGroups: NavGroup[] = [
    {
      label: "Kontent",
      items: [
        { href: "/admin", label: "Kurslar", icon: LayoutGrid },
        { href: "/admin/landing", label: "Landing sahifasi", icon: MonitorSmartphone },
      ],
    },
    {
      label: "Savdo",
      items: [
        { href: "/admin/analytics", label: "Sotuv statistikasi", icon: BarChart3 },
        { href: "/admin/leads", label: "O‘quvchilar", icon: Users },
        { href: "/admin/payments", label: "To‘lovlar", icon: Wallet },
        { href: "/admin/launch-settings", label: "Sotuv sozlamalari", icon: SlidersHorizontal },
      ],
    },
    {
      label: "AI savdo",
      items: [{ href: "/admin/ai-department/voice-sales", label: "Ovozli agent", icon: Sparkles }],
    },
  ];

  const extraItems: NavItem[] = [
    ...(liveSessionsEnabled
      ? [{ href: "/admin/live-sessions", label: "Jonli darslar", icon: Radio }]
      : []),
    ...(installmentsEnabled
      ? [{ href: "/admin/installments", label: "Bo‘lib to‘lash", icon: CalendarClock }]
      : []),
    { href: "/admin/waitlist", label: "Kutish ro‘yxati", icon: ListPlus },
    { href: "/admin/promo-codes", label: "Promo-kodlar", icon: Tag },
    { href: "/admin/reviews", label: "Sharhlar", icon: Star },
    { href: "/admin/ai-department", label: "AI bo‘limi", icon: Sparkles },
  ];
  const groups = [...primaryGroups, { label: "Qo‘shimcha", items: extraItems }];
  const allItems = groups.flatMap((group) => group.items);
  const activeItem = allItems.find((item) => isActive(pathname, item.href));
  const selectValue = activeItem?.href ?? (pathname.startsWith("/admin/ai-department") ? "/admin/ai-department" : "");
  const extraIsActive = extraItems.some((item) => isActive(pathname, item.href)) ||
    (pathname.startsWith("/admin/ai-department/") && !pathname.startsWith("/admin/ai-department/voice-sales"));

  return (
    <nav aria-label="Admin bo‘limlari" className="admin-navigation">
      <div className="admin-navigation-mobile">
        <label className="sr-only" htmlFor={`${idPrefix}-admin-section`}>Admin bo‘limiga o‘tish</label>
        <select
          id={`${idPrefix}-admin-section`}
          value={selectValue}
          onChange={(e) => router.push(e.target.value as never)}
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white"
        >
          {groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.items.map((item) => (
                <option key={item.href} value={item.href}>{item.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="admin-navigation-desktop space-y-5">
        {primaryGroups.map((group) => (
          <NavSection key={group.label} group={group} pathname={pathname} />
        ))}
        <details className="group" open={extraIsActive}>
          <summary className="cursor-pointer list-none px-3 text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase marker:hidden">
            <span className="inline-flex items-center gap-2">Qo‘shimcha <span className="text-[9px]">⌄</span></span>
          </summary>
          <div className="mt-2 space-y-1">
            {extraItems.map((item) => {
              const active = isActive(pathname, item.href);
              return <NavLink key={item.href} item={item} active={active} />;
            })}
          </div>
        </details>
      </div>
    </nav>
  );
}

function NavSection({ group, pathname }: { group: NavGroup; pathname: string }) {
  return (
    <div>
      <p className="px-3 text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase">{group.label}</p>
      <div className="mt-2 space-y-1">
        {group.items.map((item) => <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} />)}
      </div>
    </div>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href as never}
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
}

function isActive(pathname: string, href: string) {
  if (href === "/admin") {
    return pathname === "/admin" || pathname.startsWith("/admin/courses") || pathname.startsWith("/admin/lessons");
  }
  if (href === "/admin/ai-department") {
    return pathname === href ||
      (pathname.startsWith(`${href}/`) && !pathname.startsWith(`${href}/voice-sales`));
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
