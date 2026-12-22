import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useStaffMemberProfile(id?: string) {
  return useQuery({ queryKey: ["staff-member-profile", id], enabled: !!id, queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("id,user_id,display_name,email,phone,preferred_city,points,user_type,created_at,member_since,extended_hours_access").eq("id", id!).single();
    if (error) throw error;
    return data;
  } });
}
export function useUpdateStaffMemberProfile() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (input: { id: string; name: string; email: string; phone: string; city: string; memberSince: string }) => {
    const { data, error } = await supabase.rpc("update_staff_member_profile", { p_profile: input.id, p_name: input.name, p_email: input.email, p_phone: input.phone, p_city: input.city, p_member_since: input.memberSince || null });
    if (error) throw error;
    if (!data?.id) throw new Error("Profile was not saved");
    return data;
  }, onSuccess: () => { for (const key of ["staff-member-profile", "member360", "admin_all_users", "customer-report", "user_profile"]) qc.invalidateQueries({ queryKey: [key] }); } });
}
