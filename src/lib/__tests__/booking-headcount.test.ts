import { describe, expect, it } from "vitest";
import { bookingHeadcount, savedHeadcount, validateHeadcount, headcountDescription } from "../../../supabase/functions/_shared/booking-headcount";

describe("booking headcount", () => {
  it("preserves a selected group size instead of defaulting to one", () => {
    expect(savedHeadcount({ session_type: "group", num_players: 4 })).toBe(4);
  });
  it("recovers Anita's legacy Couple count as two", () => {
    expect(savedHeadcount({ session_type: "couple" })).toBe(2);
  });
  it("does not invent Toshinori's historical group size", () => {
    expect(savedHeadcount({ session_type: "group" })).toBeNull();
  });
  it("does not infer a historical practice count", () => {
    expect(savedHeadcount({ session_type: "practice" })).toBeNull();
  });
  it("adds each active child once without mutating the parent's saved count", () => {
    const parent = { id: "parent", num_players: 2 };
    const children = [{ parent_booking_id: "parent", num_players: 1, status: "confirmed" }, { parent_booking_id: "parent", num_players: 3, status: "cancelled" }, { parent_booking_id: "other", num_players: 6 }];
    expect(bookingHeadcount(parent, children)).toBe(3);
    expect(parent.num_players).toBe(2);
  });
  it("keeps aggregate unknown when a component is unknown", () => {
    expect(bookingHeadcount({ id: "parent", num_players: 2 }, [{ parent_booking_id: "parent", session_type: "group" }])).toBeNull();
  });
  it("rejects group counts that contradict the chosen price tier", () => {
    expect(() => validateHeadcount(1, "group")).toThrow();
    expect(validateHeadcount(4, "group")).toBe(4);
  });
  it("accepts older requests without guessing group sizes", () => {
    expect(validateHeadcount(undefined, "group")).toBeNull();
    expect(validateHeadcount(undefined, "couple")).toBe(2);
  });
  it("rejects invalid counts", () => {
    for (const value of [0, 7, 1.5, "2"]) expect(() => validateHeadcount(value)).toThrow();
  });
  it("repairs metadata idempotently without removing contact or payment facts", () => {
    const original = "Email: saved@example.test\nNumber of persons: 1\nAmount paid: INR 1000";
    const booking = { session_type: "couple", num_players: 2 };
    const corrected = headcountDescription(original, booking);
    expect(corrected).toContain("Number of persons: 2");
    expect(corrected).toContain("Email: saved@example.test\nAmount paid: INR 1000");
    expect(headcountDescription(corrected, booking)).toBe(corrected);
  });
});