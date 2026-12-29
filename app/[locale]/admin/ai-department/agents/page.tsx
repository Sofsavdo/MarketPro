import { redirect } from "@/i18n/navigation";

export default async function LegacyAgentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect({ href: "/admin/ai-department", locale });
}
