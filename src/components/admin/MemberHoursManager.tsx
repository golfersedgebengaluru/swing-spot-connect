import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Clock, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { HoursBookingReview } from "./HoursBookingReview";
import { useAllCities } from "@/hooks/useBookings";

const ADJUST_REASONS = ["Correction", "Comp", "Refund", "Other"] as const;

type Member = {
  id: string;
  user_id: string | null;
  display_name: string | null;
  preferred_city: string | null;
  hours_purchased: number;
  hours_used: number;
};

type Adjustment = {
  type: string;
  hours: number;
  note: string;
  reason: string;
  city: string;
};

function AdjustHoursForm({ member, city, saving, onSave, onCancel, onRecordSession }: { member: Member; city?: string | null; saving: boolean; onSave: (data: Adjustment) => void; onCancel: () => void; onRecordSession: () => void }) {
  const [form, setForm] = useState<Adjustment>({ type: "correction_debit", hours: 0, note: "", reason: "", city: city || member.preferred_city || "" });
  const { data: cities = [] } = useAllCities();
  const valid = Number.isFinite(form.hours) && form.hours > 0 && Boolean(form.reason) && Boolean(form.note.trim()) && Boolean(form.city);
  return (
    <div className="space-y-4">
      <div className="rounded-md bg-muted p-3 text-sm"><p>{member.display_name || "Member"}</p><p className="text-muted-foreground">Remaining: {member.hours_purchased - member.hours_used} hrs</p></div>
      <Button variant="outline" className="w-full gap-2" onClick={onRecordSession} disabled={saving}><CalendarDays className="h-4 w-4" />Record session · Manual Booking</Button>
      {!city && <div><Label>Location</Label><Select value={form.city} onValueChange={city => setForm({ ...form, city })}><SelectTrigger aria-label="Adjustment location"><SelectValue placeholder="Select location" /></SelectTrigger><SelectContent>{cities.map(city => <SelectItem key={city} value={city}>{city}</SelectItem>)}</SelectContent></Select></div>}
      <div><Label>Action</Label><Select value={form.type} onValueChange={(type) => setForm({ ...form, type })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="correction_debit">Remove hours · Balance correction</SelectItem><SelectItem value="purchase">Add Hours</SelectItem><SelectItem value="adjustment">Adjustment</SelectItem></SelectContent></Select></div>
      <div><Label>Hours</Label><Input type="number" min="0" step="0.5" value={form.hours || ""} onChange={(event) => setForm({ ...form, hours: Number(event.target.value) })} onBlur={() => form.hours < 0 && setForm({ ...form, hours: 0 })} /></div>
      <div><Label>Reason</Label><Select value={form.reason} onValueChange={(reason) => setForm({ ...form, reason })}><SelectTrigger><SelectValue placeholder="Select a reason" /></SelectTrigger><SelectContent>{ADJUST_REASONS.map((reason) => <SelectItem key={reason} value={reason}>{reason}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>Note</Label><Input value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="Details for the audit trail" /></div>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button><Button disabled={!valid || saving} onClick={() => onSave({ ...form, note: form.note.trim() })}>{saving ? "Saving…" : "Confirm"}</Button></div>
    </div>
  );
}

export function MemberHoursManager({ member, mode, selectedCity, onClose }: { member: Member; mode: "adjust" | "history"; selectedCity?: string | null; onClose: () => void }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());

  const save = async (adjustment: Adjustment) => {
    if (saving) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc("admin_adjust_member_hours", { _profile_id: member.id, _city: adjustment.city, _action: adjustment.type, _hours: adjustment.hours, _reason: adjustment.reason, _note: adjustment.note, _request_id: requestId });
      if (error) throw error;
      if (!data) throw new Error("Hours update was not confirmed");
      await Promise.all(["admin_all_users", "member_hours", "hours_transactions", "hours-booking-review", "member360", "user_hours_balance"].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
      toast({ title: "Hours updated" });
      onClose();
    } catch (error) {
      toast({ title: "Hours update failed", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally { setSaving(false); }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>{mode === "adjust" ? "Adjust Hours" : "Hours History"}</DialogTitle></DialogHeader>
        {mode === "adjust" ? <AdjustHoursForm member={member} city={selectedCity} saving={saving} onSave={save} onCancel={onClose} onRecordSession={() => { onClose(); navigate(`/admin?tab=bookinglogs&openManualBooking=1&bookingProfile=${encodeURIComponent(member.id)}`); }} /> : <HoursBookingReview profileId={member.id} city={selectedCity} />}
      </DialogContent>
    </Dialog>
  );
}

export function HoursActionLabel({ mode }: { mode: "adjust" | "history" }) {
  return mode === "adjust" ? <><Clock className="mr-2 h-4 w-4" />Adjust Hours</> : <><History className="mr-2 h-4 w-4" />Hours History</>;
}