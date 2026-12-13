import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { HoursBookingReview } from "../HoursBookingReview";
const { rpc, toast } = vi.hoisted(() => ({ rpc: vi.fn(), toast: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
});
describe("historical hours booking confirmation", () => {
  it("requires explicit staff selection and calls only the no-charge link operation", async () => {
    const transaction = { id: "hours-1", type: "deduction", hours: 2, note: "Verified session", created_at: "2026-05-15Z", booking_id: null, service_date: "2026-05-15" };
    rpc.mockImplementation(async (name: string) => ({ error: null, data: name === "admin_hours_booking_review" ? { transactions: [transaction], bookings: [{ id: "booking-1", start_time: "2026-05-15Z", city: "Chennai", session_type: "practice", expected_hours: 2, service_date: "2026-05-15" }] } : null }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><HoursBookingReview profileId="profile-1" city="Chennai" /></QueryClientProvider>);
    const confirm = await screen.findByRole("button", { name: "Confirm booking link for hours-1" });
    expect(confirm).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option"));
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_link_hours_booking", { _transaction_id: "hours-1", _booking_id: "booking-1" }));
    expect(rpc.mock.calls.some(([name]) => name === "admin_adjust_member_hours")).toBe(false);
  });
});