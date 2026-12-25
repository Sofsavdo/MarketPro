import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { updateProfile } from "@/lib/lms/profile-actions";
import { getMyReferralStats } from "@/lib/lms/referral-actions";
import { ReferralCard } from "@/components/profile/referral-card";
import { updateMyVoiceCallConsent } from "@/lib/voice-sales/actions";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";

export default async function ProfilePage() {
  const t = await getTranslations("auth");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const [referralStats, launchSettings] = await Promise.all([
    getMyReferralStats(),
    getAcademyLaunchSettings(),
  ]);

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle>{profile?.full_name || profile?.phone || user.phone}</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={updateProfile} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="full_name">{t("fullName")}</Label>
              <Input id="full_name" name="full_name" defaultValue={profile?.full_name ?? ""} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="phone">{t("phone")}</Label>
              <Input id="phone" value={profile?.phone ?? user.phone ?? ""} disabled />
            </div>
            <Button type="submit" className="mt-2">
              {t("save")}
            </Button>
          </form>
          <form action={updateMyVoiceCallConsent} className="mt-6 border-t border-slate-800 pt-5">
            <label className="flex items-start gap-3 text-sm leading-6 text-slate-400">
              <input type="checkbox" name="voiceCallConsent" defaultChecked={profile?.voice_call_consent ?? false} className="mt-1 accent-amber-500" />
              <span>{t("voiceCallConsent")}</span>
            </label>
            <Button type="submit" variant="outline" className="mt-3">{t("save")}</Button>
          </form>
        </CardContent>
      </Card>

      {launchSettings.subscriptionsEnabled && referralStats.code && (
        <ReferralCard
          code={referralStats.code}
          count={referralStats.count}
          nextTierCount={referralStats.nextTier?.count ?? null}
          nextTierMonths={referralStats.nextTier?.months ?? null}
          siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? "https://izdosh.uz"}
        />
      )}
    </div>
  );
}
