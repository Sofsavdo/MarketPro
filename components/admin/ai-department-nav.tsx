"use client";

import { usePathname } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  MessageSquare,
  Lightbulb,
  Users,
  ListChecks,
  BrainCircuit,
  ShieldQuestion,
  FileBarChart,
  UsersRound,
  CalendarClock,
  Send,
  PhoneCall,
} from "lucide-react";

const CORE_TABS = [
  { href: "/admin/ai-department", label: "AI boshqaruvi", icon: MessageSquare },
  { href: "/admin/ai-department/voice-sales", label: "Ovozli sotuv", icon: PhoneCall },
  { href: "/admin/ai-department/tasks", label: "Vazifalar", icon: ListChecks },
  { href: "/admin/ai-department/objections", label: "E'tirozlar", icon: ShieldQuestion },
  { href: "/admin/ai-department/reports", label: "Hisobotlar", icon: FileBarChart },
  { href: "/admin/ai-department/agents", label: "Mutaxassislar", icon: UsersRound },
  { href: "/admin/ai-department/brand", label: "Brend xotirasi", icon: BrainCircuit },
] as const;

const EXTRA_TABS = [
  { href: "/admin/ai-department/content", label: "Kontent", icon: Lightbulb },
  { href: "/admin/ai-department/competitors", label: "Raqobatchilar", icon: Users },
  { href: "/admin/ai-department/meetings", label: "Yig‘ilishlar", icon: CalendarClock },
  { href: "/admin/ai-department/telegram", label: "Telegram", icon: Send },
] as const;

export function AiDepartmentNav() {
  const pathname = usePathname();
  const extraActive = EXTRA_TABS.some((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`));

  return (
    <nav aria-label="AI savdo bo‘limlari" className="-mx-1 min-w-0 border-b border-slate-800 pb-3">
      <div className="scrollbar-hide flex snap-x gap-1.5 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible">
        {CORE_TABS.map((tab) => {
          const active = pathname === tab.href || (tab.href !== "/admin/ai-department" && pathname.startsWith(`${tab.href}/`));
          return <AiTab key={tab.href} tab={tab} active={active} />;
        })}
      </div>
      <details className="mt-2" open={extraActive}>
        <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-lg border border-transparent px-2 text-xs font-medium text-slate-500 hover:border-slate-700 hover:bg-slate-800 hover:text-white marker:hidden">
          Qo‘shimcha vositalar <span aria-hidden="true" className="text-[10px]">⌄</span>
        </summary>
        <div className="mt-1 grid gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-2 sm:grid-cols-2">
          {EXTRA_TABS.map((tab) => {
            const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            return <AiTab key={tab.href} tab={tab} active={active} />;
          })}
        </div>
      </details>
    </nav>
  );
}

function AiTab({ tab, active }: { tab: (typeof CORE_TABS)[number] | (typeof EXTRA_TABS)[number]; active: boolean }) {
  return (
    <Link
      href={tab.href as never}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex min-h-10 shrink-0 snap-start items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors",
        active
          ? "border-amber-300/25 bg-amber-400 text-slate-950"
          : "border-transparent text-slate-400 hover:border-slate-700 hover:bg-slate-800 hover:text-white",
      )}
    >
      <tab.icon className="h-4 w-4" />
      {tab.label}
    </Link>
  );
}
