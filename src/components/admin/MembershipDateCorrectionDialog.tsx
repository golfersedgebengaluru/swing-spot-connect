import { useMemo, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useCorrectMembershipDates, type MembershipRow } from "@/hooks/useMemberships";
import { membershipEndDate } from "@/lib/membership-recognition";
import { calendarDateLabel } from "@/lib/member-since";

export function MembershipDateCorrectionDialog({ membership, onClose }: { membership: MembershipRow; onClose: () => void }) {
  const { toast } = useToast();
  const correct = useCorrectMembershipDates();
  const [startsOn, setStartsOn] = useState(membership.starts_on);
  const [months, setMonths] = useState(String(membership.validity_months));
  const [reason, setReason] = useState("");
  const monthCount = Math.round(Number(months));
  const validMonths = Number.isFinite(monthCount) && monthCount >= 1 && monthCount <= 60;
  const endsOn = useMemo(
    () => startsOn && validMonths ? membershipEndDate(startsOn, monthCount) : null,
    [startsOn, validMonths, monthCount],
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!startsOn || !validMonths || !endsOn) {
      toast({ title: "Check the membership dates", description: "Choose a start date and a validity from 1 to 60 months.", variant: "destructive" });
      return;
    }
    if (!reason.trim()) {
      toast({ title: "Enter a correction reason", variant: "destructive" });
      return;
    }
    try {
      const result = await correct.mutateAsync({
        membershipId: membership.id,
        startsOn,
        validityMonths: monthCount,
        expectedStartsOn: membership.starts_on,
        expectedEndsOn: membership.ends_on,
        expectedValidityMonths: membership.validity_months,
        reason: reason.trim(),
      });
      toast({
        title: result.unchanged ? "Membership dates unchanged" : "Membership dates updated",
        description: `Valid ${calendarDateLabel(result.starts_on)} to ${calendarDateLabel(result.ends_on)}. Invoice and payment unchanged.${Number(result.hours_closed) > 0 ? ` ${Number(result.hours_closed)} unused hours expired.` : ""}`,
      });
      onClose();
    } catch (error) {
      toast({ title: "Dates not saved", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit membership dates</DialogTitle>
          <DialogDescription>
            Correct {membership.label}. This changes revenue recognition and follows the centre’s existing hour-expiry setting. The sale, invoice, payment and GST stay unchanged.
          </DialogDescription>
        </DialogHeader>
        <form id="membership-date-correction" onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="membership-start-date">Start date</Label>
            <Input id="membership-start-date" type="date" required value={startsOn} onChange={(event) => setStartsOn(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="membership-validity-months">Valid for (months)</Label>
            <Input
              id="membership-validity-months"
              type="number"
              min={1}
              max={60}
              required
              value={months || ""}
              onChange={(event) => setMonths(event.target.value)}
              onBlur={() => {
                const value = Math.round(Number(months));
                setMonths(value >= 1 && value <= 60 ? String(value) : "");
              }}
            />
          </div>
          <div className="rounded-md bg-muted/40 p-3 text-sm">
            <span className="text-muted-foreground">End date </span>
            <span className="font-medium">{endsOn ? calendarDateLabel(endsOn) : "Enter a valid start and duration"}</span>
          </div>
          <p className="text-xs text-muted-foreground">Hours already expired, removed or kept after an earlier expiry are not restored by a later date correction.</p>
          <div>
            <Label htmlFor="membership-date-reason">Correction reason</Label>
            <Textarea id="membership-date-reason" required maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why are these dates being corrected?" />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={correct.isPending}>Cancel</Button>
          <Button type="submit" form="membership-date-correction" disabled={correct.isPending}>
            {correct.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save dates"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
