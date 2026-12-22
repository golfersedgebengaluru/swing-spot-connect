import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BookingPaymentActions } from "@/components/BookingPaymentActions";

const base = { remaining: 9, hoursRequired: 2, needsApproval: false, coaching: false, canBook: true, pending: false, paymentUrl: "/book?duration=120", onBook: vi.fn() };
function open(overrides = {}) { render(<MemoryRouter><BookingPaymentActions {...base} {...overrides} /></MemoryRouter>); }
describe("explicit booking payment choices", () => {
  it("does not book until the member explicitly chooses hours", () => {
    const onBook = vi.fn(); open({ onBook });
    expect(onBook).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Pay with Cash Balance / Online" })).toHaveAttribute("href", base.paymentUrl);
    fireEvent.click(screen.getByRole("button", { name: "Book with Hours" }));
    expect(onBook).toHaveBeenCalledOnce();
  });
  it("accepts an exactly sufficient hours balance", () => { open({ remaining: 2 }); expect(screen.getByRole("button", { name: "Book with Hours" })).toBeEnabled(); });
  it("hides hours when insufficient while retaining money payment", () => {
    open({ remaining: 1 });
    expect(screen.queryByRole("button", { name: "Book with Hours" })).not.toBeInTheDocument();
    expect(screen.getByText("This booking needs 2h; you have 1h.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pay with Cash Balance / Online" })).toBeInTheDocument();
  });
  it("does not offer hours on a pay-only bay", () => { open({ hoursRequired: null }); expect(screen.queryByRole("button", { name: "Book with Hours" })).not.toBeInTheDocument(); expect(screen.getByRole("link")).toBeInTheDocument(); });
  it.each([{ hoursLoading: true }, { hoursError: true }, { remaining: NaN }])("does not offer unverified hours: %o", (state) => { open(state); expect(screen.queryByRole("button", { name: "Book with Hours" })).not.toBeInTheDocument(); });
  it("preserves coaching requests with deduction on approval", () => { open({ coaching: true, needsApproval: true, remaining: 0 }); expect(screen.getByRole("button", { name: "Request Coaching Session" })).toBeEnabled(); expect(screen.queryByRole("link")).not.toBeInTheDocument(); });
  it("blocks both actions for an invalid slot", () => { open({ canBook: false }); for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled(); expect(screen.queryByRole("link")).not.toBeInTheDocument(); });
});