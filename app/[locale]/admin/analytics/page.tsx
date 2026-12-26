import { createAdminClient } from "@/lib/supabase/server";
import { formatSom, APP_TIME_ZONE } from "@/lib/utils";
import { BookOpen, Star, Users, Wallet, TrendingUp } from "lucide-react";

export default async function AdminAnalyticsPage() {
  const admin = await createAdminClient();
  const nowIso = new Date().toISOString();
  const nowInTashkent = new Date(new Date().toLocaleString("en-US", { timeZone: APP_TIME_ZONE }));
  const monthStart = new Date(Date.UTC(nowInTashkent.getFullYear(), nowInTashkent.getMonth(), 1) - 5 * 60 * 60 * 1000);

  const { data: metricRows, error } = await admin.rpc("get_admin_analytics_metrics", {
    p_month_start: monthStart.toISOString(),
    p_now: nowIso,
  });
  if (error || !metricRows?.[0]) {
    console.error("[admin/analytics] Aggregate query failed:", error?.message ?? "empty_result");
    throw new Error("admin_analytics_metrics_unavailable");
  }

  const metrics = metricRows[0];
  const cards = [
    { icon: Users, label: "Ro‘yxatdan o‘tganlar", value: String(metrics.total_students ?? 0) },
    { icon: BookOpen, label: "Kursga kirish olganlar", value: String(metrics.unique_buyers ?? 0) },
    { icon: Wallet, label: "Jami tushum", value: formatSom(metrics.total_revenue), accent: true },
    { icon: TrendingUp, label: "Shu oy tushumi", value: formatSom(metrics.month_revenue), accent: true },
    { icon: BookOpen, label: "Nashr qilingan kurslar", value: `${metrics.published_courses ?? 0} / ${metrics.total_courses ?? 0}` },
    { icon: Star, label: "Ko‘rib chiqiladigan sharhlar", value: String(metrics.pending_reviews ?? 0) },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-white">Sotuv statistikasi</h1>
      <p className="mt-1 text-sm text-slate-500">Kurs xaridi, tushum va kontent holati. Tushum faqat muvaffaqiyatli to‘lovlardan hisoblanadi.</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ icon: Icon, label, value, accent }) => (
          <div key={label} className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
            <div className="flex items-center gap-2 text-slate-400">
              <Icon className="h-4 w-4 text-amber-400" />
              <p className="text-xs">{label}</p>
            </div>
            <p className={`mt-2 text-xl font-bold ${accent ? "text-amber-400" : "text-white"}`}>{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
