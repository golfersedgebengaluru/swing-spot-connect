import { useState } from "react";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { creditMoney, useCustomerRefunds, useCompleteCustomerRefund } from "@/hooks/useMemberCredit";
import type { Database } from "@/integrations/supabase/types";

type Refund = Database["public"]["Tables"]["customer_refund_requests"]["Row"];
export function CustomerRefunds({ customerKeys, city, staff = false }: { customerKeys?: string[]; city?: string; staff?: boolean }) {
  const { data: rows, isLoading, error, refetch } = useCustomerRefunds(customerKeys, city);
  const complete = useCompleteCustomerRefund();
  const { toast } = useToast();
  const [target, setTarget] = useState<Refund | null>(null);
  const [method, setMethod] = useState("");
  const [reference, setReference] = useState("");
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading refunds…</p>;
  if (error) return <div role="alert"><p className="text-destructive text-sm">Unable to load refunds.</p><Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button></div>;
  if (!rows?.length) return null;
  return <section className="space-y-3">
    <h3 className="font-medium">Refund requests</h3>
    <div className="max-h-72 overflow-y-auto divide-y divide-border">
      {rows.map(r => <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="min-w-0 space-y-1"><p className="font-medium">{creditMoney(Number(r.amount), r.currency)} · {r.city}</p><p className="text-xs text-muted-foreground">{format(new Date(r.created_at), "d MMM yyyy")} · {r.source_type === "membership" ? "Membership cancellation" : r.source_type === "checkout" ? "Unconfirmed payment" : "Booking cancellation"}</p>{r.payment_reference && <p className="text-xs text-muted-foreground break-all">Payment: {r.payment_reference}</p>}{r.status === "completed" && <p className="text-xs text-muted-foreground break-all">{r.payment_method} · {r.completion_reference}</p>}</div>
        <div className="flex items-center gap-2"><Badge variant={r.status === "completed" ? "secondary" : "outline"}>{r.status === "completed" ? "Refund completed" : "Awaiting refund"}</Badge>{staff && r.status === "pending" && <Button size="sm" variant="outline" onClick={() => { setTarget(r); setMethod(""); setReference(""); }}>Record refund</Button>}</div>
      </div>)}
    </div>
    <Dialog open={!!target} onOpenChange={open => { if (!open) setTarget(null); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md"><DialogHeader><DialogTitle>Record completed refund</DialogTitle><DialogDescription>{target && creditMoney(Number(target.amount), target.currency)}. Return the money first, then record the payment here.</DialogDescription></DialogHeader>
        <Label>Paid by</Label><Select value={method} onValueChange={setMethod}><SelectTrigger><SelectValue placeholder="Payment method" /></SelectTrigger><SelectContent>{["Cash", "UPI", "Bank transfer", "Razorpay", "Cashfree", "Card"].map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select>
        <Label htmlFor="refund-reference">Refund reference / cash receipt</Label><Input id="refund-reference" value={reference} onChange={e => setReference(e.target.value)} maxLength={255} />
        <DialogFooter><Button variant="outline" onClick={() => setTarget(null)} disabled={complete.isPending}>Cancel</Button><Button disabled={!method || !reference.trim() || complete.isPending} onClick={async () => { if (!target) return; try { await complete.mutateAsync({ id: target.id, method, reference }); setTarget(null); toast({ title: "Refund completion saved" }); } catch (e) { toast({ title: "Not saved", description: e instanceof Error ? e.message : "Please try again", variant: "destructive" }); } }}>Save completed refund</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}