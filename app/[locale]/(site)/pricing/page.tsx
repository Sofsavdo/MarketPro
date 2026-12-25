import { getTranslations, getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Check, Sparkles } from "lucide-react";
import { formatSom, cn } from "@/lib/utils";
import { SUBSCRIPTION_PRICE } from "@/lib/pricing";
import { SubscribeButtons } from "@/components/course/subscribe-buttons";
import { createClient } from "@/lib/supabase/server";
import { getPublishedCourses } from "@/lib/courses";
import { isTezCheckReady } from "@/lib/payments/tezcheck";
import type { Locale } from "@/i18n/routing";

const TIER_FEATURES: Record<"start" | "standard" | "pro", string[]> = {
  start: ["featVideo", "featMaterials", "featCommunity", "featMentorGroup"],
  standard: ["featVideo", "featMaterials", "featCommunity", "featMentorGroup", "featLive2x"],
  pro: ["featVideo", "featMaterials", "featCommunity", "featMentorGroup", "featLive3x"],
};

export default async function PricingPage() {
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  const tezcheckAvailable = isTezCheckReady();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Despite the name, getPublishedCourses() returns every course (including
  // unpublished "coming soon" ones, which the catalog pages also show) — but
  // an unsold, not-yet-priced course must not drag the "starting from"
  // teaser here down to 0, so this is scoped to courses actually on sale.
  const sellableCourses = (await getPublishedCourses()).filter(
    (c) => c.is_published && c.price_start > 0,
  );
  const tierStartingPrice = {
    start: sellableCourses.length ? Math.min(...sellableCourses.map((c) => c.price_start)) : null,
    standard: sellableCourses.length
      ? Math.min(...sellableCourses.map((c) => c.price_standard))
      : null,
    pro: sellableCourses.length ? Math.min(...sellableCourses.map((c) => c.price_pro)) : null,
  };

  return (
    <div className="pricing-page mx-auto max-w-5xl px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/15 bg-amber-300/[0.07] px-3 py-1.5 text-[10px] font-semibold tracking-[0.15em] text-amber-200 uppercase"><Sparkles className="h-3 w-3" /> Izdosh Academy</span>
        <h1 className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl">{t("pricing.title")}</h1>
        <p className="mx-auto mt-3 max-w-xl leading-6 text-slate-400">{t("pricing.subtitle")}</p>
      </div>

      {/* Subscription — "start" access to every course */}
      <div className="mt-14">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold text-white">{t("pricing.tabSubscription")}</h2>
          <Badge>{t("pricing.mostPopular")}</Badge>
        </div>

        <Card className="mt-6 overflow-hidden rounded-3xl border-amber-400/25 bg-[radial-gradient(ellipse_at_100%_0%,rgba(201,162,39,.11),transparent_42%),linear-gradient(145deg,#101e33,#0b1729)] shadow-2xl shadow-slate-950/20">
          <CardHeader>
            <CardTitle>{t("pricing.subscriptionTitle")}</CardTitle>
            <CardDescription>{t("pricing.subscriptionDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 pt-0 sm:grid-cols-[minmax(0,1fr)_minmax(250px,310px)] sm:items-center">
            <ul className="grid gap-3 sm:grid-cols-2">
              {(["featVideo", "featMaterials", "featCommunity", "featMentorGroup"] as const).map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-3 text-xs leading-5 text-slate-300">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />{t(`pricing.${feature}`)}
                </li>
              ))}
            </ul>
            <div className="rounded-2xl border border-amber-300/15 bg-slate-950/35 p-4 sm:p-5">
              <p className="text-sm text-slate-400">{t("pricing.monthly")}</p>
              <p className="mt-1 text-3xl font-bold tracking-tight text-white">
                {formatSom(SUBSCRIPTION_PRICE.monthly, locale)}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">{t("pricing.compareSubscriptionDesc")}</p>
              <div className="mt-4">
                <SubscribeButtons plan="monthly" isLoggedIn={!!user} tezcheckAvailable={tezcheckAvailable} />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="mt-6 text-center text-sm text-slate-500">
          <p>{t("pricing.guaranteeNoteMain")}</p>
          <p className="mt-1">
            {t("pricing.guaranteeNoteCaveat")}{" "}
            <Link href="/refund-policy" className="text-amber-400 hover:underline">
              {t("pricing.guaranteeNoteLink")}
            </Link>
          </p>
        </div>
      </div>

      {/* Answers "which one should I pick" before the two pricing systems
          are shown side by side with nothing tying them together. */}
      <div className="mt-10 grid gap-4 rounded-xl border border-slate-800 bg-slate-900/40 p-5 sm:grid-cols-2">
        <div>
          <p className="text-sm font-semibold text-amber-400">{t("pricing.compareSubscriptionTitle")}</p>
          <p className="mt-1 text-sm text-slate-400">{t("pricing.compareSubscriptionDesc")}</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-amber-400">{t("pricing.compareCourseTitle")}</p>
          <p className="mt-1 text-sm text-slate-400">{t("pricing.compareCourseDesc")}</p>
        </div>
      </div>

      {/* Three lifetime tariffs — buy one course outright, tiered by how much live/mentor access it includes */}
      <div className="mt-16">
        <h2 className="text-xl font-semibold text-white">{t("pricing.tabCourses")}</h2>
        <p className="mt-1 text-sm text-slate-400">{t("pricing.tiersDesc")}</p>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {(["start", "standard", "pro"] as const).map((tier) => (
          <Card key={tier} className={cn("card-lift overflow-hidden rounded-2xl", tier === "standard" && "border-amber-400/35 shadow-xl shadow-amber-950/10")}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{t(`course.tier${capitalize(tier)}`)}</CardTitle>
                  {tier === "standard" && <Badge>{t("pricing.mostPopular")}</Badge>}
                </div>
                {tierStartingPrice[tier] !== null && (
                  <p className="text-lg font-bold text-amber-500">
                    {t("home.coursesSection.from")} {formatSom(tierStartingPrice[tier]!, locale)}
                  </p>
                )}
              </CardHeader>
              <CardContent className="pt-0">
                <ul className="space-y-2 text-sm text-slate-300">
                  {TIER_FEATURES[tier].map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      {t(`pricing.${feat}`)}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>

        <p className="mt-4 text-center text-sm text-slate-500">
          {t("pricing.tierPickNote")}{" "}
          <Link href="/courses" className="text-amber-400 hover:underline">
            {t("home.coursesSection.viewAll")}
          </Link>
        </p>
      </div>
    </div>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
