import { redirect } from "@/i18n/navigation";

export default async function LegacyMeetingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect({ href: "/admin/ai-department/reports", locale });
}
