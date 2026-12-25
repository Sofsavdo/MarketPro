import { createAdminClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollFadeX } from "@/components/admin/scroll-fade-x";
import { Link } from "@/i18n/navigation";
import { formatSom, formatDate } from "@/lib/utils";
import { refundPayment } from "@/lib/lms/admin-actions";
import { getTezCheckStatus } from "@/lib/payments/tezcheck";
import { TezCheckConnectionCheck } from "@/components/admin/tezcheck-connection-check";
import { ConfirmDeleteForm } from "@/components/admin/confirm-delete-form";

const PAGE_SIZE = 50;

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const supabase = await createAdminClient();
  const tezcheck = getTezCheckStatus();

  const { data: payments, count: totalPayments } = await supabase
    .from("payments")
    .select("id, created_at, provider, course_id, subscription_plan, discount_amount, amount, status", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  const { data: courses } = await supabase.from("courses").select("id, title_uz");
  const courseById = new Map((courses ?? []).map((c) => [c.id, c.title_uz]));

  const paid = (payments ?? []).filter((p) => p.status === "paid");
  const totalRevenue = paid.reduce((sum, p) => sum + p.amount, 0);
  const totalPages = Math.max(1, Math.ceil((totalPayments ?? 0) / PAGE_SIZE));

  const statusVariant = {
    paid: "default",
    pending: "outline",
    failed: "outline",
    refunded: "outline",
  } as const;

  return (
    <div>
      <h1 className="text-2xl font-bold text-white">To&apos;lovlar</h1>

      <section className="mt-5 rounded-xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5" aria-labelledby="tezcheck-status-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="tezcheck-status-title" className="font-semibold text-white">TezCheck yagona checkout</h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-400">
              TezCheck kassa sahifasida faol bo‘lgan Click, Payme, Uzum va boshqa usullarni mijozga ko‘rsatadi.
              Yangi xaridlar uchun TezCheck asosiy usul; eski Click/Payme checkoutlari ham vaqtincha tanlanadi.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-medium ${tezcheck.apiConfigured ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>
            {tezcheck.apiConfigured ? "API ulangan" : "API sozlanmagan"}
          </span>
        </div>
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <p className="rounded-lg border border-slate-800 p-3 text-slate-400">
            API tokeni va kassa kodi: <span className={tezcheck.apiConfigured ? "text-emerald-300" : "text-amber-300"}>{tezcheck.apiConfigured ? "mavjud" : "Railway Variables’da TEZCHECK_API_TOKEN va TEZCHECK_CASH_DESK_CODE kerak"}</span>
          </p>
          <p className="rounded-lg border border-slate-800 p-3 text-slate-400">
            Webhook imzo kaliti: <span className={tezcheck.webhookConfigured ? "text-emerald-300" : "text-amber-300"}>{tezcheck.webhookConfigured ? "mavjud" : "Railway Variables’da TEZCHECK_WEBHOOK_SECRET kerak"}</span>
          </p>
        </div>
        <p className="mt-3 break-all text-xs text-slate-500">
          TezCheck webhook manzili: {process.env.NEXT_PUBLIC_SITE_URL ?? "https://izdosh.uz"}/api/payments/tezcheck/webhook
        </p>
        <TezCheckConnectionCheck />
      </section>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 p-5">
          <p className="text-sm text-slate-400">Ushbu sahifadagi tushum</p>
          <p className="mt-1 text-2xl font-bold text-amber-500">{formatSom(totalRevenue)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 p-5">
          <p className="text-sm text-slate-400">Ushbu sahifadagi to&apos;langanlar</p>
          <p className="mt-1 text-2xl font-bold text-white">{paid.length}</p>
        </div>
        <div className="rounded-xl border border-slate-800 p-5">
          <p className="text-sm text-slate-400">Barcha tranzaksiyalar</p>
          <p className="mt-1 text-2xl font-bold text-white">{totalPayments ?? 0}</p>
        </div>
      </div>

      <div className="mt-8">
       <ScrollFadeX>
        <table className="w-full min-w-[860px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-left text-slate-400">
              <th className="py-2 pr-4">Sana</th>
              <th className="py-2 pr-4">Provayder</th>
              <th className="py-2 pr-4">Kurs / Obuna</th>
              <th className="py-2 pr-4">Chegirma</th>
              <th className="py-2 pr-4">Summa</th>
              <th className="py-2 pr-4">Holat</th>
              <th className="py-2 pr-4"></th>
            </tr>
          </thead>
          <tbody>
            {(payments ?? []).map((p) => (
              <tr key={p.id} className="border-b border-slate-900">
                <td className="py-3 pr-4 text-slate-400">
                  {formatDate(p.created_at)}
                </td>
                <td className="py-3 pr-4 capitalize text-slate-300">{p.provider}</td>
                <td className="py-3 pr-4 text-white">
                  {p.course_id ? (courseById.get(p.course_id) ?? "—") : `Obuna (${p.subscription_plan})`}
                </td>
                <td className="py-3 pr-4 text-slate-400">
                  {p.discount_amount > 0 ? `-${formatSom(p.discount_amount)}` : "—"}
                </td>
                <td className="py-3 pr-4 text-white">{formatSom(p.amount)}</td>
                <td className="py-3 pr-4">
                  <Badge variant={statusVariant[p.status]}>{p.status}</Badge>
                </td>
                <td className="py-3 pr-4">
                  {p.status === "paid" && (
                    <ConfirmDeleteForm
                      action={refundPayment.bind(null, p.id)}
                      message={`Bu amal ${formatSom(p.amount)} miqdoridagi to'lovni "qaytarilgan" deb belgilaydi va kursga kirishni bekor qiladi — lekin Click/Payme orqali haqiqiy pulni AVTOMATIK qaytarmaydi, buni alohida to'lov tizimi panelidan qilishingiz kerak bo'ladi. Davom etasizmi?`}
                    >
                      <button type="submit" className="text-red-400 hover:underline">
                        Qaytarish
                      </button>
                    </ConfirmDeleteForm>
                  )}
                </td>
              </tr>
            ))}
            {!payments?.length && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  Hozircha to&apos;lovlar yo&apos;q
                </td>
              </tr>
            )}
          </tbody>
        </table>
       </ScrollFadeX>
      </div>

      {totalPages > 1 && (
        <div className="mt-5 flex items-center justify-between gap-3 text-sm">
          {page > 1 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/payments?page=${page - 1}`}>← Oldingi</Link>
            </Button>
          ) : <span />}
          <span className="text-slate-500">Sahifa {page} / {totalPages}</span>
          {page < totalPages ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/payments?page=${page + 1}`}>Keyingi →</Link>
            </Button>
          ) : <span />}
        </div>
      )}
    </div>
  );
}
