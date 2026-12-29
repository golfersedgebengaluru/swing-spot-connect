import { describe, expect, it } from "vitest";
import { bookingCancellationAmount, bookingCancellationEntitlement } from "../booking-cancellation";

describe("booking cancellation entitlement", () => {
  it("deducts a configured 10% charge from ₹2360 for an external cash refund", () => {
    expect(bookingCancellationAmount(2360, 10)).toBe(2124);
  });
  it("keeps the full paid value when the configured charge is zero", () => {
    expect(bookingCancellationAmount(2360, 0)).toBe(2360);
  });
  it("does not award money when the configured charge is 100%", () => {
    expect(bookingCancellationAmount(2360, 100)).toBe(0);
  });
  it("rejects invalid configured charges rather than awarding full credit", () => {
    expect(() => bookingCancellationAmount(2360, -1)).toThrow();
    expect(() => bookingCancellationAmount(2360, 101)).toThrow();
  });
  it("returns the whole payment to store credit whatever the configured charge", () => {
    expect(bookingCancellationEntitlement(2360, 10, "advance_credit")).toBe(2360);
    expect(bookingCancellationEntitlement(2360, 100, "advance_credit")).toBe(2360);
  });
  it("deducts the charge only from an external cash refund", () => {
    expect(bookingCancellationEntitlement(2360, 10, "external_refund")).toBe(2124);
  });
  it("rejects an impossible paid amount for either disposition", () => {
    expect(() => bookingCancellationEntitlement(-1, 10, "advance_credit")).toThrow();
    expect(() => bookingCancellationEntitlement(Number.NaN, 10, "external_refund")).toThrow();
  });
});
