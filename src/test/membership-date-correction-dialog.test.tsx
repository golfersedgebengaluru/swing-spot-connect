import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MembershipsCard } from "@/components/admin/MembershipsCard";

const state = vi.hoisted(() => ({ save: vi.fn(), toast: vi.fn(), status: "active" }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: state.toast }) }));
vi.mock("@/hooks/useBookings", () => ({ useBays: () => ({ data: [{ city: "Bengaluru", currency: "INR" }] }) }));
vi.mock("@/hooks/useMemberships", () => ({
  useCustomerMemberships: () => ({ data: [{
    id: "membership", user_id: "member", city: "Bengaluru", label: "Birdie", product_id: null,
    revenue_transaction_id: "sale", refund_transaction_id: null, invoice_line_item_id: "line", sold_on: "2026-09-01",
    amount: 25000, taxable_amount: 21186.44, gst_amount: 3813.56, validity_months: 3,
    starts_on: "2026-09-01", ends_on: "2026-11-30", hours: 25, hours_remaining: 20,
    hours_state: "active", hours_closed: 0, hours_closed_at: null, status: state.status,
    cancelled_on: null, refund_amount: null, credit_note_id: null, cancel_note: null,
    cancelled_by: null, created_by: "staff", created_at: "2026-09-01", updated_at: "2026-09-01",
  }], isLoading: false, error: null, refetch: vi.fn() }),
  useCancelMembership: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCorrectMembershipDates: () => ({ mutateAsync: state.save, isPending: false }),
}));

beforeEach(() => {
  state.status = "active";
  state.save.mockReset().mockResolvedValue({ success: true, unchanged: false, starts_on: "2026-08-20", ends_on: "2026-11-19", validity_months: 3, hours_closed: 0 });
  state.toast.mockReset();
});

it("previews the calculated end date and saves an audited correction", async () => {
  render(<MembershipsCard keys={["member"]} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit dates" }));
  fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-08-20" } });
  expect(screen.getByText("19 Nov 2026")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Correction reason"), { target: { value: "Joined in August" } });
  const form = screen.getByRole("dialog").querySelector("#membership-date-correction")!;
  fireEvent.submit(form);
  await waitFor(() => expect(state.save).toHaveBeenCalledWith({
    membershipId: "membership", startsOn: "2026-08-20", validityMonths: 3,
    expectedStartsOn: "2026-09-01", expectedEndsOn: "2026-11-30", expectedValidityMonths: 3,
    reason: "Joined in August",
  }));
  expect(state.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Membership dates updated" }));
});

it("requires a reason before saving", () => {
  render(<MembershipsCard keys={["member"]} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit dates" }));
  fireEvent.submit(screen.getByRole("dialog").querySelector("#membership-date-correction")!);
  expect(state.save).not.toHaveBeenCalled();
  expect(state.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Enter a correction reason" }));
});

it("keeps the editor open when the server refuses the correction", async () => {
  state.save.mockRejectedValue(new Error("Outside your location"));
  render(<MembershipsCard keys={["member"]} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit dates" }));
  fireEvent.change(screen.getByLabelText("Correction reason"), { target: { value: "Correction" } });
  fireEvent.submit(screen.getByRole("dialog").querySelector("#membership-date-correction")!);
  await waitFor(() => expect(state.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Dates not saved", description: "Outside your location" })));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});

it("does not offer date correction for cancelled plans", () => {
  state.status = "cancelled";
  render(<MembershipsCard keys={["member"]} />);
  expect(screen.queryByRole("button", { name: "Edit dates" })).not.toBeInTheDocument();
});
