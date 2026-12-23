import { useState } from "react";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAdminCity } from "@/contexts/AdminCityContext";
import { useStaffMemberProfile, useUpdateStaffMemberProfile } from "@/hooks/useStaffMemberProfile";
import { useToast } from "@/hooks/use-toast";
import { calendarDateLabel } from "@/lib/member-since";

type Profile = NonNullable<ReturnType<typeof useStaffMemberProfile>["data"]>;
function Form({ profile, derivedSince, onClose }: { profile: Profile; derivedSince?: string | null; onClose: () => void }) {
  const { availableCities } = useAdminCity();
  const { toast } = useToast();
  const save = useUpdateStaffMemberProfile();
  const [values, setValues] = useState({ name: profile.display_name || "", email: profile.email || "", phone: profile.phone || "", city: profile.preferred_city || "", memberSince: profile.member_since || "" });
  const field = (key: keyof typeof values, value: string) => setValues(v => ({ ...v, [key]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try { await save.mutateAsync({ id: profile.id, ...values }); toast({ title: "Profile updated" }); onClose(); }
    catch (error) { toast({ title: "Profile not saved", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" }); }
  };
  const cities = [...new Set([profile.preferred_city, ...availableCities].filter(Boolean))];
  return <form onSubmit={submit} className="space-y-4">
    <div><Label htmlFor="staff-name">Display Name</Label><Input id="staff-name" required value={values.name} onChange={e => field("name", e.target.value)} /></div>
    <div><Label htmlFor="staff-email">Email</Label><Input id="staff-email" type="email" value={values.email} onChange={e => field("email", e.target.value)} /></div>
    <div><Label htmlFor="staff-phone">Phone</Label><Input id="staff-phone" type="tel" value={values.phone} onChange={e => field("phone", e.target.value)} /></div>
    <div><Label htmlFor="staff-city">Preferred City</Label><Select value={values.city || undefined} onValueChange={v => field("city", v)}><SelectTrigger id="staff-city"><SelectValue placeholder="Select city" /></SelectTrigger><SelectContent>{cities.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
    <div><Label htmlFor="staff-member-since">Member since</Label><Input id="staff-member-since" type="date" max={format(new Date(), "yyyy-MM-dd")} value={values.memberSince} onChange={e => field("memberSince", e.target.value)} /><p className="mt-1 text-xs text-muted-foreground">Original joining date only. To correct a purchased plan, use Edit dates under Memberships. Billing stays unchanged.</p><p className="mt-1 text-xs text-muted-foreground">Leave blank to use recorded history{derivedSince ? `: ${calendarDateLabel(derivedSince)}` : ""}.</p></div>
    <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending || !values.name.trim()}>{save.isPending ? "Saving…" : "Save"}</Button></div>
  </form>;
}
export function StaffEditProfileDialog({ profileId, derivedSince, onClose }: { profileId: string; derivedSince?: string | null; onClose: () => void }) {
  const profile = useStaffMemberProfile(profileId);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md"><DialogHeader><DialogTitle>Edit Profile</DialogTitle><DialogDescription>Update contact details and the original membership joining date.</DialogDescription></DialogHeader>{profile.isLoading ? <p role="status">Loading profile…</p> : profile.error ? <div role="alert"><p>Could not load this profile.</p><Button variant="outline" onClick={() => profile.refetch()}>Retry</Button></div> : profile.data && <Form profile={profile.data} derivedSince={derivedSince} onClose={onClose} />}</DialogContent></Dialog>;
}
