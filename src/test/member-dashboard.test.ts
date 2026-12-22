import { describe, expect, it } from "vitest";
import { hasUsableBalance, nextMemberBookings } from "@/lib/member-dashboard";

describe("dashboard wallet", () => {
  it("shows only finite positive balances", () => {
    for (const value of [undefined, null, 0, -1, NaN, Infinity]) expect(hasUsableBalance(value)).toBe(false);
    expect(hasUsableBalance(0.5)).toBe(true);
    expect(hasUsableBalance(100000)).toBe(true);
  });
});

describe("upcoming member bookings", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  const booking = (id: string, hours: number, status = "confirmed", parent_booking_id: string | null = null) => ({
    id, status, parent_booking_id, start_time: new Date(now + hours * 3600000).toISOString(),
  });
  it("excludes past, current, pending, cancelled, rejected and linked sessions", () => {
    expect(nextMemberBookings([
      booking("past", -1), booking("current", 0), booking("pending", 1, "pending"),
      booking("cancelled", 2, "cancelled"), booking("rejected", 3, "rejected"),
      booking("child", 4, "confirmed", "parent"), booking("future", 5),
    ], now).map(b => b.id)).toEqual(["future"]);
  });
  it("returns the nearest five without changing the source order", () => {
    const rows = [7, 6, 5, 4, 3, 2, 1].map(n => booking(String(n), n));
    expect(nextMemberBookings(rows, now).map(b => b.id)).toEqual(["1", "2", "3", "4", "5"]);
    expect(rows[0].id).toBe("7");
  });
});