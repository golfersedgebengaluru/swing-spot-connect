import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Link2, MinusCircle, PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { csvCell } from "@/lib/customer-report";

type HoursEntry = { id: string; type: string; hours: number; note: string | null; created_at: string; booking_id: string | null; service_date: string | null };
type Candidate = { id: string; start_time: string; city: string; session_type: string; expected_hours: number; service_date: string };
type Review = { transactions: HoursEntry[]; bookings: Candidate[] };

export function HoursBookingReview({ profileId, city }: { profileId: string; city?: string | null }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ["hours-booking-review", profileId, city],
    queryFn: async () => {
      const result = await supabase.rpc("admin_hours_booking_review", { _profile_id: profileId, _city: city || undefined });
      if (result.error) throw result.error;
      const value = result.data;
      if (!value || typeof value !== "object" || Array.isArray(value) || !Array.isArray(value.transactions) || !Array.isArray(value.bookings)) throw new Error("Unable to load hours history");
      return value as unknown as Review;
    },
  });
  const link = async (entry: HoursEntry) => {
    const bookingId = selected[entry.id];
    if (!bookingId || saving) return;
    setSaving(entry.id);
    try {
      const result = await supabase.rpc("admin_link_hours_booking", { _transaction_id: entry.id, _booking_id: bookingId });
      if (result.error) throw result.error;
      await Promise.all(["hours-booking-review", "hours_transactions", "admin_all_users", "member360", "all_bookings"].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
      toast({ title: "Booking linked", description: "Hours balance unchanged." });
    } catch (error) {
      toast({ title: "Booking link failed", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally { setSaving(null); }
  };
  const unresolved = data?.transactions.filter(entry => entry.type === "deduction" && !entry.booking_id) ?? [];
  const download = () => {
    const rows = [["Transaction ID", "Hours", "Service date", "Recorded", "Note", "Review status"], ...unresolved.map(entry => [entry.id, entry.hours, entry.service_date, entry.created_at, entry.note, "Booking missing — review required"])];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "hours-booking-review.csv"; anchor.click(); URL.revokeObjectURL(url);
  };
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading history…</p>;
  if (error) return <p className="text-sm text-destructive">{error.message}</p>;
  if (!data?.transactions.length) return <p className="text-sm text-muted-foreground">No transactions yet.</p>;
  return <div className="space-y-3">
    {unresolved.length > 0 && <div className="flex items-center justify-between gap-2 border-b pb-2"><p className="text-sm text-destructive">Booking missing: {unresolved.length}</p><Button variant="ghost" size="icon" title="Export missing booking review" aria-label="Export missing booking review" onClick={download}><Download className="h-4 w-4" /></Button></div>}
    {data.transactions.map(entry => {
      const missing = entry.type === "deduction" && !entry.booking_id;
      const candidates = data.bookings.filter(booking => Number(booking.expected_hours) === Number(entry.hours) && (!entry.service_date || entry.service_date === booking.service_date));
      const debit = entry.type === "deduction" || Number(entry.hours) < 0;
      return <div key={entry.id} className="space-y-2 rounded-md border p-3 text-sm">
        <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-2">{debit ? <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" /> : <PlusCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}<div className="min-w-0"><p className="capitalize">{entry.type}</p><p className="break-words text-xs text-muted-foreground">{entry.note || "—"}</p>{entry.booking_id && <p className="text-xs text-muted-foreground">Booking linked</p>}{missing && <p className="text-xs text-destructive">Booking missing · Review required</p>}</div></div><div className="shrink-0 text-right"><p>{entry.hours} hrs</p><p className="text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleDateString()}</p></div></div>
        {missing && (candidates.length ? <div className="flex min-w-0 items-center gap-2"><Select value={selected[entry.id] || ""} onValueChange={id => setSelected(previous => ({ ...previous, [entry.id]: id }))}><SelectTrigger className="min-w-0 flex-1" aria-label={`Existing booking for ${entry.id}`}><SelectValue placeholder="Select verified existing booking" /></SelectTrigger><SelectContent>{candidates.map(booking => <SelectItem key={booking.id} value={booking.id}>{booking.service_date} · {booking.city} · {booking.session_type} · {booking.expected_hours} hrs · {booking.id.slice(0, 8)}</SelectItem>)}</SelectContent></Select><Button variant="outline" size="icon" disabled={!selected[entry.id] || Boolean(saving)} title="Confirm link without deducting hours again" aria-label={`Confirm booking link for ${entry.id}`} onClick={() => link(entry)}><Link2 className="h-4 w-4" /></Button></div> : <p className="text-xs text-muted-foreground">No matching uncharged booking on record.</p>)}
      </div>;
    })}
  </div>;
}