"use client";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";

export function LogoutButton({ label }: { label: string }) {
  const router = useRouter();

  async function handleLogout() {
    const { createClient } = await import("@/lib/supabase/client");
    const supabase = createClient();
    await supabase.auth.signOut();
    router.refresh();
    router.push("/");
  }

  return (
    <Button variant="outline" size="sm" onClick={handleLogout}>
      {label}
    </Button>
  );
}
