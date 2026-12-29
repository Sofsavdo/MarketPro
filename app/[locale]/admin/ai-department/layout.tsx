import { AiDepartmentNav } from "@/components/admin/ai-department-nav";

export default function AiDepartmentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-white">AI ish ofisi</h1>
        <p className="mt-1 text-sm text-slate-400">
          G‘oya va ssenariy tayyorlang, vazifalarni kuzating, sotuv hamda kontent natijalarini tahlil qiling.
        </p>
      </div>
      <AiDepartmentNav />
      {children}
    </div>
  );
}
