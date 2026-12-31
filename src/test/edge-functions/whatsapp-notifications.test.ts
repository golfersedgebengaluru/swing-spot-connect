import { describe, expect, it } from "vitest";
import {
  formatInr,
  formatWhatsappDate,
  formatWhatsappTime,
  invoiceDedupeKey,
  normalizeWhatsappPhone,
  WHATSAPP_EVENTS,
  whatsappTemplateParameters,
} from "../../../supabase/functions/_shared/whatsapp-templates";

describe("WhatsApp transactional notification rules", () => {
  it("normalizes Indian profile numbers to Meta's digits-only format", () => {
    expect(normalizeWhatsappPhone("+91 99808 77844")).toBe("919980877844");
    expect(normalizeWhatsappPhone("9980877844")).toBe("919980877844");
    expect(normalizeWhatsappPhone("09980877844")).toBe("919980877844");
    expect(normalizeWhatsappPhone("123")).toBeNull();
  });

  it("uses one stable key for an unpaid invoice and a new key for each payment amount", () => {
    expect(invoiceDedupeKey({ id: "invoice-1", amountPaid: 0, paymentStatus: "unpaid" }))
      .toBe("invoice_payment_update:invoice-1:issued");
    expect(invoiceDedupeKey({ id: "invoice-1", amountPaid: 1000, paymentStatus: "partial" }))
      .toBe("invoice_payment_update:invoice-1:partial:1000.00");
    expect(invoiceDedupeKey({ id: "invoice-1", amountPaid: 2000, paymentStatus: "paid" }))
      .toBe("invoice_payment_update:invoice-1:paid:2000.00");
  });

  it("keeps the four approved templates positional and notification-only", () => {
    expect(WHATSAPP_EVENTS).toEqual([
      "booking_confirmation",
      "coaching_status_update",
      "upcoming_booking_reminder",
      "invoice_payment_update",
    ]);
    expect(whatsappTemplateParameters({ event: "booking_confirmation", name: "Rahul", city: "Bengaluru", date: "12 January 2027", time: "6:00 pm" }))
      .toEqual(["Rahul", "Bengaluru", "12 January 2027", "6:00 pm"]);
    expect(whatsappTemplateParameters({ event: "coaching_status_update", name: "Rahul", city: "Bengaluru", date: "12 January 2027", coachingStatus: "approved" }))
      .toEqual(["Rahul", "12 January 2027", "Bengaluru", "approved"]);
    expect(whatsappTemplateParameters({ event: "upcoming_booking_reminder", name: "Rahul", city: "Bengaluru", date: "12 January 2027", time: "6:00 pm" }))
      .toEqual(["Rahul", "Bengaluru", "12 January 2027", "6:00 pm"]);
    expect(whatsappTemplateParameters({ event: "invoice_payment_update", name: "Rahul", city: "Bengaluru", invoiceLabel: "Your payment receipt", amount: "INR 2,360.00" }))
      .toEqual(["Rahul", "Your payment receipt", "Bengaluru", "INR 2,360.00"]);
  });

  it("formats Bengaluru times in the centre timezone and amounts in INR", () => {
    expect(formatWhatsappDate("2027-01-12T12:30:00Z")).toBe("12 January 2027");
    expect(formatWhatsappTime("2027-01-12T12:30:00Z")).toBe("6:00 pm");
    expect(formatInr(2360)).toBe("INR 2,360.00");
  });
});
