export function bookingCancellationAmount(paid: number, feePercent: number): number {
  if (!Number.isFinite(paid) || paid < 0 || !Number.isFinite(feePercent) || feePercent < 0 || feePercent > 100) {
    throw new Error("Invalid cancellation amount or charge");
  }
  return Math.max(0, Math.round((paid * (100 - feePercent) / 100 + Number.EPSILON) * 100) / 100);
}

export type CancellationChargeDisposition = "advance_credit" | "external_refund";

// Store credit returns the whole payment; only an external cash refund carries the city's charge.
export function bookingCancellationEntitlement(
  paid: number,
  feePercent: number,
  disposition: CancellationChargeDisposition,
): number {
  if (!Number.isFinite(paid) || paid < 0) throw new Error("Invalid cancellation amount or charge");
  return disposition === "advance_credit" ? paid : bookingCancellationAmount(paid, feePercent);
}
