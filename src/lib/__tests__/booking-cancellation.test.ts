import { describe, expect, it } from "vitest";
import { bookingCancellationAmount } from "../booking-cancellation";

describe("booking cancellation entitlement", () => {
  it("deducts a configured 10% charge from ₹2360 for either disposition", () => {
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
});