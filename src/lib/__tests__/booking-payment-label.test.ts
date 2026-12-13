import { describe, expect, it } from "vitest";
import { bookingPaymentLabel } from "../booking-payment-label";
describe("booking payment evidence labels", () => {
  const booking = { billing_status: "immediate", invoice_id: null };
  it("identifies hours payments without implying monetary revenue", () => expect(bookingPaymentLabel(booking, true, false)).toBe("Member hours"));
  it("keeps confirmed bookings with no payment evidence unknown", () => expect(bookingPaymentLabel(booking, false, false)).toBe("Payment not recorded"));
  it("uses explicit monetary evidence even without an invoice pointer", () => expect(bookingPaymentLabel(booking, false, true)).toBe("Money payment"));
  it("identifies deferred corporate billing", () => expect(bookingPaymentLabel({ ...booking, billing_status: "deferred" }, false, false)).toBe("Corporate billing"));
});