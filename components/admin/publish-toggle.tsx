"use client";

import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { toggleCoursePublished } from "@/lib/lms/admin-actions";
import { Button } from "@/components/ui/button";

export function PublishToggle({
  courseId,
  isPublished,
}: {
  courseId: string;
  isPublished: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function toggle() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await toggleCoursePublished(courseId, !isPublished);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        router.refresh();
      } catch {
        setError("Amal bajarilmadi. Sahifani yangilab, qayta urinib ko‘ring.");
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1.5">
      <Button size="sm" variant="outline" disabled={pending} onClick={toggle}>
        {pending ? "Saqlanmoqda…" : isPublished ? "Yashirish" : "Chop etish"}
      </Button>
      {error && <span role="alert" className="max-w-56 text-right text-[11px] leading-4 text-red-300">{error}</span>}
    </span>
  );
}
