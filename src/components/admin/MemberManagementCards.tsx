import { useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { UserCoachAssignment } from "./UserCoachAssignment";
import { UserCorporateAssignment } from "./UserCorporateAssignment";
import { UserAccessDialog } from "./UserAccessDialog";
import { useUserAccessDetails } from "@/hooks/useUserAccessDetails";
import { useAdmin } from "@/hooks/useAdmin";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export function MemberManagementCards({ profile }: { profile: { id: string; user_id: string | null; display_name: string | null; email: string | null; extended_hours_access: boolean | null } }) {
  const [accessOpen, setAccessOpen] = useState(false);
  const access = useUserAccessDetails(profile.user_id);
  const { isAdmin } = useAdmin();
  const qc = useQueryClient();
  const { toast } = useToast();
  const toggle = useMutation({ mutationFn: async () => {
    const { data, error } = await supabase.from("profiles").update({ extended_hours_access: !profile.extended_hours_access }).eq("id", profile.id).select("id").single();
    if (error) throw error;
    if (!data) throw new Error("Access was not saved");
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["staff-member-profile"] }); qc.invalidateQueries({ queryKey: ["admin_all_users"] }); toast({ title: "Extended hours access updated" }); }, onError: (error) => toast({ title: "Access not saved", description: error.message, variant: "destructive" }) });
  return <>
    <Card><CardHeader><CardTitle className="text-lg">Coaching assignment</CardTitle></CardHeader><CardContent><UserCoachAssignment studentProfileId={profile.id} studentLabel={profile.display_name || "This member"} /></CardContent></Card>
    <Card><CardHeader><CardTitle className="text-lg">Corporate memberships</CardTitle></CardHeader><CardContent><UserCorporateAssignment profileId={profile.id} profileLabel={profile.display_name || "This member"} /></CardContent></Card>
    <Card><CardHeader><CardTitle className="text-lg">Access</CardTitle></CardHeader><CardContent className="space-y-3">
      {!profile.user_id ? <p className="text-sm text-muted-foreground">Profile-only member — no sign-in account linked. Roles can be assigned after they sign in.</p> : access.isLoading ? <p role="status">Loading access…</p> : access.error ? <div role="alert"><p>Could not load access.</p><Button variant="outline" onClick={() => access.refetch()}>Retry access</Button></div> : <><p className="text-sm">Sign-in account linked</p><div className="flex flex-wrap gap-2">{access.data?.roles.length ? access.data.roles.map(role => <Badge key={role} variant="secondary">{role === "site_admin" ? "Site-Admin" : role === "admin" ? "Admin" : role === "coach" ? "Coach" : "User"}</Badge>) : <span className="text-sm text-muted-foreground">Standard user — no elevated permissions.</span>}</div>{access.data?.siteAdmin && <p className="text-sm">Assigned locations: {access.data.cities.join(", ") || "None"}</p>}{access.data?.admin && <p className="text-sm text-muted-foreground">Full access across all locations.</p>}</>}
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm">Extended hours access: {profile.extended_hours_access ? "Enabled" : "Disabled"}</p><Button variant="outline" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate()}>{profile.extended_hours_access ? "Disable" : "Enable"} Extended Hours</Button></div>
      {isAdmin && <Button variant="outline" size="sm" onClick={() => setAccessOpen(true)}>Manage Access</Button>}
    </CardContent></Card>
    {accessOpen && <UserAccessDialog user={profile} open onClose={() => setAccessOpen(false)} />}
  </>;
}
