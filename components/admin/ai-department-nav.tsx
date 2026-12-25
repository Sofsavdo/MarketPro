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

const TABS = [
  { href: "/admin/ai-department", label: "Chat", icon: MessageSquare },
  { href: "/admin/ai-department/voice-sales", label: "Ovozli sotuv", icon: PhoneCall },
  { href: "/admin/ai-department/content", label: "Kontent", icon: Lightbulb },
  { href: "/admin/ai-department/competitors", label: "Raqobatchilar", icon: Users },
  { href: "/admin/ai-department/tasks", label: "Tasklar", icon: ListChecks },
  { href: "/admin/ai-department/objections", label: "E'tirozlar", icon: ShieldQuestion },
  { href: "/admin/ai-department/reports", label: "Hisobotlar", icon: FileBarChart },
  { href: "/admin/ai-department/meetings", label: "Yig'ilishlar", icon: CalendarClock },
  { href: "/admin/ai-department/agents", label: "Mutaxassislar", icon: UsersRound },
  { href: "/admin/ai-department/brand", label: "Brend xotirasi", icon: BrainCircuit },
  { href: "/admin/ai-department/telegram", label: "Telegram", icon: Send },
] as const;

export function AiDepartmentNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="AI bo‘limlari" className="-mx-1 min-w-0 border-b border-slate-800 pb-3">
      <div className="scrollbar-hide flex snap-x gap-1.5 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible">
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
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
      })}
      </div>
    </nav>
  );
}
