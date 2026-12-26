import { AiDepartmentNav } from "@/components/admin/ai-department-nav";

export default function AiDepartmentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-white">AI savdo boshqaruvi</h1>
        <p className="mt-1 text-sm text-slate-400">
          Ovozli sotuv agenti, qo‘ng‘iroqlar tahlili, ROP tavsiyalari va agent sozlamalari.
        </p>
      </div>
      <AiDepartmentNav />
      {children}
    </div>
  );
}
