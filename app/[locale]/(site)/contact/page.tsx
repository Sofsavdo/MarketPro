import { getTranslations, setRequestLocale } from "next-intl/server";
import { Send, AtSign } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-static";
export const revalidate = 3600;

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("legal.contact");

  const channels = [
    { icon: Send, label: t("telegram"), value: "@izdosh_akademy", href: "https://t.me/izdosh_akademy" },
    {
      icon: AtSign,
      label: t("instagram"),
      value: "@izdosh.academy",
      href: "https://instagram.com/izdosh.academy",
    },
  ];

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center">
      <h1 className="text-3xl font-bold text-white">{t("title")}</h1>
      <p className="mt-2 text-slate-400">{t("subtitle")}</p>
      <p className="mt-1 text-sm text-slate-500">{t("company")}</p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {channels.map((c) => (
          <Card key={c.label}>
            <CardContent className="flex flex-col items-center gap-2 p-6">
              <c.icon className="h-6 w-6 text-amber-500" />
              <p className="text-sm text-slate-400">{c.label}</p>
              <a href={c.href} className="text-sm font-medium text-white hover:text-amber-400">
                {c.value}
              </a>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
