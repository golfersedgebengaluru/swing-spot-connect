import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  remaining?: number;
  hoursRequired: number | null;
  hoursLoading?: boolean;
  hoursError?: boolean;
  needsApproval: boolean;
  coaching: boolean;
  canBook: boolean;
  pending: boolean;
  paymentUrl: string;
  onBook: () => void;
}

export function BookingPaymentActions({ remaining, hoursRequired, hoursLoading, hoursError, needsApproval, coaching, canBook, pending, paymentUrl, onBook }: Props) {
  const enoughHours = !hoursLoading && !hoursError && Number.isFinite(remaining) && hoursRequired !== null && Number.isFinite(hoursRequired) && hoursRequired > 0 && remaining >= hoursRequired;
  return (
    <div className="mt-4 space-y-2">
      {!needsApproval && <p className="text-sm font-medium">Choose how to book</p>}
      {!needsApproval && (hoursLoading ? (
        <p className="text-sm text-muted-foreground" role="status">Checking your hours…</p>
      ) : hoursError ? (
        <p className="text-sm text-muted-foreground" role="alert">Your hours balance could not be checked.</p>
      ) : hoursRequired === null ? (
        <p className="text-sm text-muted-foreground">This bay is pay-per-use; hours cannot be used.</p>
      ) : !enoughHours ? (
        <p className="text-sm text-muted-foreground">This booking needs {hoursRequired}h; you have {remaining ?? 0}h.</p>
      ) : <p className="text-sm text-muted-foreground">Book with Hours uses {hoursRequired}h from your balance.</p>)}
      {(needsApproval || enoughHours) && (
        <Button variant="outline" className="w-full" onClick={onBook} disabled={!canBook || pending}>
          {pending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Booking...</> : needsApproval ? "Request Coaching Session" : "Book with Hours"}
        </Button>
      )}
      {!coaching && (canBook && !pending ? (
        <Button variant="outline" className="w-full" asChild><Link to={paymentUrl}>Pay with Cash Balance / Online</Link></Button>
      ) : <Button variant="outline" className="w-full" disabled>Pay with Cash Balance / Online</Button>)}
    </div>
  );
}