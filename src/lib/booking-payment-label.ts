export function bookingPaymentLabel(booking: { billing_status: string | null; invoice_id: string | null }, hasHours: boolean, hasMoney: boolean): string {
  if (hasHours) return "Member hours";
  if (booking.billing_status === "deferred") return "Corporate billing";
  if (hasMoney) return "Money payment";
  if (booking.invoice_id || booking.billing_status === "invoiced") return "Invoice";
  return "Payment not recorded";
}