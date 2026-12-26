import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/lms/is-admin";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";
import { Link } from "@/i18n/navigation";
import { AdminNav } from "@/components/admin/admin-nav";

// Admin pages use authenticated Supabase reads and must stay request scoped.
// Keep them dynamic while allowing the public locale routes to use ISR.
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [{ user, profile }, launchSettings] = await Promise.all([
    getCurrentProfile(),
    getAcademyLaunchSettings(),
  ]);

  if (!user) redirect("/login");
  if (profile?.role !== "admin") redirect("/dashboard");

  return (
    <div className="admin-app min-h-screen bg-slate-950">
      <header className="admin-topbar sticky top-0 z-30 border-b border-white/[0.07] bg-slate-950/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/admin" className="flex min-w-0 items-center gap-3 text-sm font-semibold text-white">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-sm font-black text-slate-950 shadow-lg shadow-amber-950/20">I</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">Izdosh Academy</span>
              <span className="mt-0.5 block text-[10px] font-medium tracking-[0.15em] text-slate-500 uppercase">Boshqaruv paneli</span>
            </span>
          </Link>
          <Link href="/dashboard" className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-amber-400/40 hover:bg-white/[0.04] hover:text-white sm:px-4 sm:text-sm">
            <span className="hidden sm:inline">O‘quvchi kabineti</span>
            <span className="sm:hidden">Kabinet</span>
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </header>
      <div className="admin-frame mx-auto grid max-w-[1500px] gap-5 px-4 py-5 sm:px-6 sm:py-7 xl:grid-cols-[224px_minmax(0,1fr)] xl:gap-8">
        <aside className="admin-sidebar hidden xl:block">
          <div className="sticky top-[92px] rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
            <div className="mb-5 px-3 pt-2">
              <p className="text-xs font-semibold text-white">Ish maydoni</p>
              <p className="mt-1 text-[11px] leading-5 text-slate-500">Kurs va savdo boshqaruvi</p>
            </div>
            <AdminNav
              idPrefix="desktop"
              liveSessionsEnabled={launchSettings.liveSessionsEnabled}
              installmentsEnabled={launchSettings.installmentEnabledTiers.length > 0}
            />
          </div>
        </aside>
        <div className="min-w-0">
          <div className="admin-mobile-navigation mb-5 xl:hidden">
            <AdminNav
              idPrefix="mobile"
              liveSessionsEnabled={launchSettings.liveSessionsEnabled}
              installmentsEnabled={launchSettings.installmentEnabledTiers.length > 0}
            />
          </div>
          <main className="admin-content min-w-0">{children}</main>
        </div>
      </div>
    </div>
  );
}
