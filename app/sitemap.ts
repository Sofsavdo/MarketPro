import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://izdosh.uz";
  const launch = await getAcademyLaunchSettings();
  const staticPaths = ["", "/courses", "/about", "/terms", "/refund-policy", "/contact"];
  if (launch.subscriptionsEnabled) staticPaths.push("/pricing");

  const entries: MetadataRoute.Sitemap = staticPaths.map((path) => ({
    url: `${siteUrl}/uz${path}`,
    lastModified: new Date(),
  }));

  try {
    const supabase = await createClient();
    const { data: courses } = await supabase.from("courses").select("slug").eq("is_published", true);

    for (const course of courses ?? []) {
      entries.push({
        url: `${siteUrl}/uz/courses/${course.slug}`,
        lastModified: new Date(),
      });
    }
  } catch {
    // Supabase not reachable at build time — static entries are still returned.
  }

  return entries;
}
