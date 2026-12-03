// Credit is reserved separately from the ledger; only the atomic booking commit
// spends it. Both payment gateways recover through calendar-sync's same path.
export interface CreditReservation {
  id: string;
  customer_id: string;
  total_amount: number;
  credit_amount: number;
  gateway_amount: number;
  order_ref: string | null;
  booking_id: string | null;
  status: "reserved" | "consumed" | "released";
  new: boolean;
}

// deno-lint-ignore no-explicit-any
type Admin = any;

export async function reserveBookingCredit(admin: Admin, input: {
  customerId: string; requestId: string; city: string; currency: string;
  total: number; payload: Record<string, unknown>; credit?: number;
}): Promise<CreditReservation> {
  const { data, error } = await admin.rpc("reserve_booking_credit", {
    p_customer: input.customerId, p_request: input.requestId, p_city: input.city,
    p_currency: input.currency, p_total: input.total, p_payload: input.payload,
    p_credit: input.credit ?? null,
  });
  if (error) throw new Error(error.message);
  if (!data?.id) throw new Error("Could not reserve customer credit");
  return data as CreditReservation;
}

export async function releaseBookingCredit(admin: Admin, id: string | null): Promise<void> {
  if (!id) return;
  const { error } = await admin.rpc("release_booking_credit", { p_request: id });
  if (error) throw new Error("Could not release credit; it will become available when the payment window ends.");
}