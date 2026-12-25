import { getTranslations, getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, Sparkles } from "lucide-react";
import { formatSom } from "@/lib/utils";
import { getPublishedCourses } from "@/lib/courses";
import { getAcademyLaunchSettings, type CourseTier } from "@/lib/academy/launch-settings";
import { createClient } from "@/lib/supabase/server";
import { SUBSCRIPTION_PRICE } from "@/lib/pricing";
import { SubscribeButtons } from "@/components/course/subscribe-buttons";
import type { Locale } from "@/i18n/routing";
import { redirect } from "next/navigation";

const PRICE_FIELD: Record<CourseTier, "price_start" | "price_standard" | "price_pro"> = {
  start: "price_start", standard: "price_standard", pro: "price_pro",
};

export default async function PricingPage() {
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  const launch = await getAcademyLaunchSettings();
  if (!launch.subscriptionsEnabled && launch.enabledCourseTiers.length <= 1) redirect("/courses");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const courses = (await getPublishedCourses()).filter((course) => course.is_published);

  return (
    <div className="pricing-page mx-auto max-w-5xl px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/15 bg-amber-300/[0.07] px-3 py-1.5 text-[10px] font-semibold tracking-[0.15em] text-amber-200 uppercase"><Sparkles className="h-3 w-3" /> Izdosh Academy</span>
        <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl">{t("pricing.title")}</h1>
        <p className="mx-auto mt-3 max-w-xl leading-6 text-slate-400">{t("pricing.subtitle")}</p>
      </div>

      {launch.subscriptionsEnabled && (
        <section className="mt-12 rounded-3xl border border-amber-400/25 bg-slate-900 p-6">
          <h2 className="text-xl font-semibold text-white">{t("pricing.subscriptionTitle")}</h2>
          <p className="mt-2 text-slate-400">{t("pricing.subscriptionDesc")}</p>
          <p className="mt-4 text-2xl font-bold text-white">{formatSom(SUBSCRIPTION_PRICE.monthly, locale)} <span className="text-sm font-normal text-slate-400">{t("pricing.monthly")}</span></p>
          <div className="mt-4 max-w-sm"><SubscribeButtons plan="monthly" isLoggedIn={!!user} /></div>
        </section>
      )}

      <section className="mt-12">
        <h2 className="text-xl font-semibold text-white">{t("pricing.tabCourses")}</h2>
        <p className="mt-1 text-sm text-slate-400">{t("pricing.tiersDesc")}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {launch.enabledCourseTiers.map((tier) => {
            const prices = courses.map((course) => course[PRICE_FIELD[tier]]).filter((price) => price > 0);
            const startingPrice = prices.length ? Math.min(...prices) : null;
            return (
              <Card key={tier} className="overflow-hidden rounded-2xl">
                <CardHeader>
                  <CardTitle className="text-base">{t(`course.tier${capitalize(tier)}`)}</CardTitle>
                  {startingPrice !== null && <p className="text-lg font-bold text-amber-500">{t("home.coursesSection.from")} {formatSom(startingPrice, locale)}</p>}
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="flex items-start gap-2 text-sm leading-6 text-slate-300"><Check className="mt-1 h-4 w-4 shrink-0 text-emerald-400" />{launch.tierBenefits[tier]}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="mt-5 text-center text-sm text-slate-500"><Link href="/courses" className="text-amber-400 hover:underline">{t("home.coursesSection.viewAll")}</Link></p>
      </section>
    </div>
  );
}

function capitalize(value: CourseTier) {
  return value[0].toUpperCase() + value.slice(1);
}
