import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Loader2 } from "lucide-react";
import { creditMoney } from "@/hooks/useMemberCredit";
import { bookingCancellationEntitlement } from "@/lib/booking-cancellation";

export type CancellationDisposition = "advance_credit" | "external_refund" | "hours";
interface Booking { id: string; city: string; bay_id?: string | null; session_type?: string | null; duration_minutes?: number; status?: string; }
interface Props { booking: Booking | null; onOpenChange: (open: boolean) => void; onConfirm: (disposition: CancellationDisposition) => void; isPending?: boolean; titlePrefix?: string; }

export function CancellationDispositionDialog({ booking, onOpenChange, onConfirm, isPending, titlePrefix }: Props) {
  const open = !!booking;
  const { data: paymentInfo, isLoading, error, refetch } = useQuery({
    queryKey: ["booking-payment-info", booking?.id], enabled: open,
    queryFn: async () => {
      if (!booking) throw new Error("Booking required");
      const [rev, config, bay] = await Promise.all([
        supabase.from("revenue_transactions").select("amount, currency, user_id, metadata").eq("booking_id", booking.id).in("transaction_type", ["payment", "guest_booking"]).eq("status", "confirmed").gt("amount", 0).maybeSingle(),
        supabase.from("bay_config").select("cancellation_fee_pct").eq("city", booking.city).maybeSingle(),
        booking.bay_id ? supabase.from("bays").select("coaching_hours, coaching_cancellation_refund_hours").eq("id", booking.bay_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      ]);
      if (rev.error || config.error || bay.error) throw new Error("Payment details could not be verified");
      const feePct = Number(config.data?.cancellation_fee_pct ?? 10);
      if (!Number.isFinite(feePct) || feePct < 0 || feePct > 100) throw new Error("Cancellation charge needs staff review");
      const multiplier = bay.data?.coaching_hours ?? 1;
      const hoursRefund = booking.status === "pending" ? 0 : (booking.session_type === "coaching" ? Math.min(bay.data?.coaching_cancellation_refund_hours ?? multiplier, multiplier) : 1) * (booking.duration_minutes ?? 60) / 60;
      const hoursCharged = booking.session_type === "coaching" ? multiplier * (booking.duration_minutes ?? 60) / 60 : (booking.duration_minutes ?? 60) / 60;
      const metadata = rev.data?.metadata;
      const creditPart = metadata && typeof metadata === "object" && !Array.isArray(metadata) ? Number(metadata.credit_amount ?? 0) : 0;
      return { paidAmount: Number(rev.data?.amount ?? 0), currency: rev.data?.currency || "INR", hasAccount: !!rev.data?.user_id, feePct, hoursRefund, hoursPenalty: booking.status === "pending" ? 0 : Math.max(0, hoursCharged - hoursRefund), creditPart };
    },
  });
  const [choice, setChoice] = useState<CancellationDisposition | null>(null);
  useEffect(() => { setChoice(null); }, [booking?.id]);
  const isPaid = (paymentInfo?.paidAmount ?? 0) > 0;
  const paid = paymentInfo?.paidAmount ?? 0;
  const creditAmount = bookingCancellationEntitlement(paid, paymentInfo?.feePct ?? 10, "advance_credit");
  const refund = bookingCancellationEntitlement(paid, paymentInfo?.feePct ?? 10, "external_refund");
  const restored = paid > 0 ? Math.round(refund * (paymentInfo?.creditPart ?? 0) / paid * 100) / 100 : 0;
  const money = (n: number) => creditMoney(n, paymentInfo?.currency || "INR");
  useEffect(() => { if (open && isPaid && !paymentInfo?.hasAccount) setChoice("external_refund"); }, [open, isPaid, paymentInfo?.hasAccount]);
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{titlePrefix ? `${titlePrefix}: ` : ""}Cancel this booking?</DialogTitle><DialogDescription>{isLoading ? "Checking payment details…" : error ? "Cancellation details are unavailable." : isPaid ? "Choose credit or request a refund." : `Hours returned: ${paymentInfo?.hoursRefund ?? 0}h.${paymentInfo?.hoursPenalty ? ` Cancellation penalty: ${paymentInfo.hoursPenalty}h.` : ""} This action cannot be undone.`}</DialogDescription></DialogHeader>
      {isLoading ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" /> : error ? <div role="alert"><p className="text-sm text-destructive">Unable to verify this booking's payment. Please retry or contact staff.</p><Button variant="outline" onClick={() => refetch()}>Retry</Button></div> : isPaid ? <RadioGroup value={choice ?? ""} onValueChange={v => setChoice(v as CancellationDisposition)}>
        <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer"><RadioGroupItem value="advance_credit" disabled={!paymentInfo?.hasAccount || isPending} className="mt-1 shrink-0" /><span className="min-w-0"><span className="block font-medium">Keep as credit</span><span className="block mt-1 text-sm text-muted-foreground">{paymentInfo?.hasAccount ? `No cancellation charge. ${money(creditAmount)} available for future bookings.` : "A member account is required to keep credit."}</span></span></label>
        <label className="flex items-start gap-3 rounded-lg border border-border p-3 cursor-pointer"><RadioGroupItem value="external_refund" disabled={isPending} className="mt-1 shrink-0" /><span className="min-w-0"><span className="block font-medium">Request refund</span><span className="block mt-1 text-sm text-muted-foreground">{paymentInfo?.feePct}% cancellation charge: {money(paid-refund)}. {restored > 0 ? `${money(restored)} returns to your credit; ${money(refund-restored)} is refunded externally.` : `${money(refund)} refunded externally.`} Staff must return the money separately.</span></span></label>
      </RadioGroup> : null}
      <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>Keep Booking</Button><Button variant="destructive" disabled={isLoading || !!error || isPending || (isPaid && !choice)} onClick={() => onConfirm(isPaid && choice ? choice : "hours")}>{isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm Cancellation"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
