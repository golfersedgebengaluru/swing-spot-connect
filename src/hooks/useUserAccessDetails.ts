import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
export function useUserAccessDetails(userId?: string | null, enabled = true) {
  return useQuery({ queryKey: ["user-access", userId], enabled: !!userId && enabled, queryFn: async () => {
    const [roles, cities] = await Promise.all([supabase.from("user_roles").select("role").eq("user_id", userId!), supabase.from("site_admin_cities").select("city").eq("user_id", userId!)]);
    if (roles.error) throw roles.error;
    if (cities.error) throw cities.error;
    const values = (roles.data ?? []).map(r => r.role);
    return { roles: values, admin: values.includes("admin"), siteAdmin: values.includes("site_admin"), coach: values.includes("coach"), cities: (cities.data ?? []).map(c => c.city) };
  } });
}
