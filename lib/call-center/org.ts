import { createAdminClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";

export type CcOrganization = Database["public"]["Tables"]["cc_organizations"]["Row"];
export type CcLead = Database["public"]["Tables"]["cc_leads"]["Row"];

/**
 * The organization this deployment's admin panel manages. Izdosh is the
 * only one today; CALL_CENTER_ORG_SLUG lets another deployment (or a future
 * multi-company admin) point at a different row without a code change.
 */
export const DEFAULT_ORG_SLUG = process.env.CALL_CENTER_ORG_SLUG ?? "izdosh";

export async function getDefaultOrg(): Promise<CcOrganization | null> {
  const admin = await createAdminClient();
  const { data } = await admin
    .from("cc_organizations")
    .select("*")
    .eq("slug", DEFAULT_ORG_SLUG)
    .maybeSingle();
  return data;
}
