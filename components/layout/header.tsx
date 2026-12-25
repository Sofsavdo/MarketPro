import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { HeaderAuth, HeaderAuthProvider } from "@/components/layout/header-auth";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";

export async function Header() {
  const [t, launchSettings] = await Promise.all([getTranslations(), getAcademyLaunchSettings()]);

  const navLinks = [
    { href: "/courses" as const, label: t("nav.courses") },
    ...(launchSettings.subscriptionsEnabled ? [{ href: "/pricing" as const, label: t("nav.pricing") }] : []),
    { href: "/about" as const, label: t("nav.about") },
  ];

  return (
    <HeaderAuthProvider>
    <header className="site-header sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 text-xl font-bold text-white">
          <span className="text-amber-500">{t("brand.name")}</span>
          <span className="hidden text-sm font-normal text-slate-400 sm:inline">Academy</span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm text-slate-300 md:flex">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} className="hover:text-white">
              {link.label}
            </Link>
          ))}
          <HeaderAuth variant="desktop" showLive={launchSettings.liveSessionsEnabled} labels={{ live: t("nav.live"), dashboard: t("nav.dashboard"), login: t("nav.login"), register: t("nav.register"), logout: t("nav.logout") }} />
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <LocaleSwitcher />
          <HeaderAuth variant="actions" showLive={launchSettings.liveSessionsEnabled} labels={{ live: t("nav.live"), dashboard: t("nav.dashboard"), login: t("nav.login"), register: t("nav.register"), logout: t("nav.logout"), courses: t("nav.courses") }} />
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <LocaleSwitcher />
          <HeaderAuth variant="mobile" showLive={launchSettings.liveSessionsEnabled} showPricing={launchSettings.subscriptionsEnabled} labels={{ live: t("nav.live"), dashboard: t("nav.dashboard"), login: t("nav.login"), register: t("nav.register"), logout: t("nav.logout"), menu: t("nav.openMenu"), close: t("nav.closeMenu"), navigation: t("nav.navigation"), courses: t("nav.courses"), pricing: t("nav.pricing"), about: t("nav.about") }} />
        </div>
      </div>
    </header>
    </HeaderAuthProvider>
  );
}
