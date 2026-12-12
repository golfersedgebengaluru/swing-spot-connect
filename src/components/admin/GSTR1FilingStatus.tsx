import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

export function GSTR1FilingStatus({ city, year, month }: { city: string; year: string; month: string }) {
  const reportMonth = `${year}-${String(Number(month) + 1).padStart(2, "0")}-01`;
  const client = useQueryClient();
  const key = ["gstr1-filing", city, reportMonth];
  const [status, setStatus] = useState("unfiled");
  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");
  const query = useQuery({ queryKey: key, queryFn: async () => {
    const { data, error } = await supabase.from("gstr1_filing_periods").select("status,filing_date,filing_reference").eq("city", city).eq("report_month", reportMonth).maybeSingle();
    if (error) throw error;
    return data;
  }});
  const save = useMutation({ mutationFn: async () => {
    const { data, error } = await supabase.from("gstr1_filing_periods").upsert({ city, report_month: reportMonth, status, filing_date: status === "filed" ? date : null, filing_reference: status === "filed" ? reference.trim() : null }, { onConflict: "city,report_month" }).select("status").single();
    if (error) throw error;
    if (!data) throw new Error("Filing confirmation was not saved");
  }, onSuccess: async () => { await client.invalidateQueries({ queryKey: key }); toast.success("Filing confirmation saved"); }, onError: (error: Error) => toast.error(error.message) });
  if (query.isLoading) return <p className="mt-4 text-sm text-muted-foreground">Checking filing confirmation…</p>;
  if (query.isError) return <div className="mt-4"><p role="alert" className="text-sm text-destructive">Filing confirmation unavailable</p><Button variant="outline" size="sm" onClick={() => query.refetch()}>Retry</Button></div>;
  if (query.data?.status === "filed") return <p className="mt-4 text-sm">Filed · {query.data.filing_date} · {query.data.filing_reference}</p>;
  return <div className="mt-4 border-t pt-4">
    <p className="mb-3 text-sm">Filing status: {query.data ? "Confirmed unfiled" : "Not confirmed"}</p>
    <div className="flex flex-wrap items-end gap-3">
      <div><Label htmlFor="filing-status">Confirmation</Label><Select value={status} onValueChange={setStatus}><SelectTrigger id="filing-status" className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="unfiled">Not filed</SelectItem><SelectItem value="filed">Filed</SelectItem></SelectContent></Select></div>
      {status === "filed" && <><div><Label htmlFor="filing-date">Actual filing date</Label><Input id="filing-date" type="date" value={date} onChange={e => setDate(e.target.value)} /></div><div><Label htmlFor="filing-reference">Filing reference</Label><Input id="filing-reference" value={reference} onChange={e => setReference(e.target.value)} /></div></>}
      <Button size="sm" disabled={save.isPending || (status === "filed" && (!date || !reference.trim()))} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save confirmation"}</Button>
    </div>
  </div>;
}