import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

// The admin layout and an admin page can both need the same verified session.
// Share that lookup only within the current server render; never persist it
// between visitors or requests.
export const getCurrentProfile = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { user: null, profile: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  return { user, profile };
});

// The public header only uses this for navigation visibility. Middleware has
// already refreshed the signed cookie, so reading its session avoids another
// remote auth round trip on every public page. Admin layouts still use the
// verified getCurrentProfile() above before granting access.
export async function getHeaderProfile() {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user ?? null;
  if (!user) return { user: null, profile: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  return { user, profile };
}
