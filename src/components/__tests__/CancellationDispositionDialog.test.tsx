import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CancellationDispositionDialog } from "../CancellationDispositionDialog";
const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
function mount(account: boolean, denied = false) {
  mocks.from.mockImplementation((table: string) => {
    const chain: Record<string, unknown> = {};
    for (const key of ["select", "eq", "in", "gt"]) chain[key] = () => chain;
    chain.maybeSingle = () => Promise.resolve({ data: table === "revenue_transactions" ? { amount: 2360, currency: "INR", user_id: account ? "member" : null, metadata: { credit_amount: 1250 } } : { cancellation_fee_pct: 10 }, error: denied ? new Error("denied") : null });
    return chain;
  });
  const onConfirm = vi.fn();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CancellationDispositionDialog booking={{ id: "booking", city: "Chennai" }} onOpenChange={vi.fn()} onConfirm={onConfirm} /></QueryClientProvider>);
  return onConfirm;
}
beforeEach(() => { cleanup(); vi.clearAllMocks(); });
describe("booking credit or refund choice", () => {
  it("offers member credit and forwards the selected outcome", async () => {
    const confirm = mount(true);
    const credit = await screen.findByRole("radio", { name: /Keep as credit/ });
    fireEvent.click(credit);
    fireEvent.click(screen.getByRole("button", { name: "Confirm Cancellation" }));
    expect(confirm).toHaveBeenCalledWith("advance_credit");
  });
  it("guests cannot retain credit and automatically select external refund", async () => {
    const confirm = mount(false);
    const credit = await screen.findByRole("radio", { name: /Keep as credit/ });
    expect(credit.hasAttribute("disabled")).toBe(true);
    await waitFor(() => expect(screen.getByRole("radio", { name: /Request refund/ }).getAttribute("aria-checked")).toBe("true"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Cancellation" }));
    expect(confirm).toHaveBeenCalledWith("external_refund");
  });
  it("returns the full payment to store credit and charges only the cash refund", async () => {
    mount(true);
    const credit = await screen.findByRole("radio", { name: /Keep as credit/ });
    expect(credit.closest("label")?.textContent).toContain("No cancellation charge");
    expect(credit.closest("label")?.textContent).toContain("2,360");
    const refund = screen.getByRole("radio", { name: /Request refund/ });
    expect(refund.closest("label")?.textContent).toContain("10% cancellation charge");
  });
  it("failed payment checks cannot accidentally cancel a paid booking as hours", async () => {
    const confirm = mount(true, true);
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Confirm Cancellation" }));
    expect(confirm).not.toHaveBeenCalled();
  });
});