import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  pay: vi.fn(),
  finalize: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "member", email: "member@example.test" } }),
}));
vi.mock("@/hooks/useMemberships", () => ({
  useCustomerMemberships: () => ({ data: [] }),
}));
vi.mock("@/lib/online-checkout", () => ({
  payForOrder: mocks.pay,
  PAYMENT_CANCELLED: "Payment cancelled",
}));
vi.mock("@/hooks/usePaymentFinalization", () => ({
  waitForPaymentFinalization: mocks.finalize,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: mocks.invoke },
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        order: () =>
          table === "products_public"
            ? Promise.resolve({
                data: [
                  {
                    id: "plan",
                    name: "Birdie",
                    price: 30000,
                    membership_hours: 25,
                    membership_validity_months: 3,
                  },
                ],
              })
            : q,
        limit: async () => ({ data: [{ currency: "INR" }] }),
      };
      return q;
    },
  },
}));
import { BirdieRenewal } from "@/components/BirdieRenewal";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.pay.mockResolvedValue(undefined);
  mocks.invoke.mockImplementation(async (name) => ({
    data:
      name === "create-razorpay-order"
        ? { order_id: "order", gateway: "razorpay" }
        : { status: "completed" },
  }));
  mocks.finalize.mockResolvedValue({ status: "completed" });
});
async function open(isBirdie = true) {
  const action = isBirdie ? "Renew and pay online" : "Buy Birdie membership";
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <BirdieRenewal city="Bengaluru" profileId="profile" isBirdie={isBirdie} />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: action }),
    ).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: action }));
  return qc;
}
describe("Birdie renewal payment decisions", () => {
  it("lets a non-Birdie customer buy through the same verified checkout", async () => {
    await open(false);
    fireEvent.click(screen.getByRole("button", { name: "Pay and join" }));
    await screen.findByText("Membership purchase complete. Your Birdie membership, hours, dates and paid invoice are now recorded.");
    expect(mocks.invoke).toHaveBeenCalledWith("create-razorpay-order", { body: { purpose: "birdie_renewal", product_id: "plan", expected_price: 30000, expected_hours: 25, expected_months: 3 } });
    expect(screen.getByRole("button", { name: "Pay and join" })).toBeDisabled();
  });
  it("keeps first-time payment disabled while completion is pending", async () => {
    mocks.finalize.mockResolvedValue({ status: "timeout" });
    await open(false);
    fireEvent.click(screen.getByRole("button", { name: "Pay and join" }));
    await screen.findByText(/Payment is being checked/);
    expect(screen.getByRole("button", { name: "Pay and join" })).toBeDisabled();
    expect(screen.queryByText(/Membership purchase complete/)).not.toBeInTheDocument();
  });
  it("shows three-month terms and asks the server to price the chosen catalogue plan", async () => {
    await open();
    expect(
      screen.getByText("25 hours · Valid for 3 months from the sale date"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pay and renew" }));
    await screen.findByText(
      "Renewal complete. Your hours, membership dates and paid invoice are now recorded.",
    );
    expect(mocks.invoke).toHaveBeenCalledWith("create-razorpay-order", {
      body: {
        purpose: "birdie_renewal",
        product_id: "plan",
        expected_price: 30000,
        expected_hours: 25,
        expected_months: 3,
      },
    });
    expect(mocks.invoke).toHaveBeenCalledWith("confirm-hour-purchase", {
      body: { razorpay_order_id: "order" },
    });
  });
  it("does not confirm an unpaid or cancelled renewal", async () => {
    mocks.pay.mockRejectedValue(new Error("Payment cancelled"));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Pay and renew" }));
    await screen.findByText(/Payment window closed/);
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.finalize).not.toHaveBeenCalled();
  });
  it("prevents another payment while verified completion remains pending", async () => {
    mocks.finalize.mockResolvedValue({ status: "timeout" });
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Pay and renew" }));
    await screen.findByText(/Payment is being checked/);
    expect(
      screen.getByRole("button", { name: "Pay and renew" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(
      screen.getByRole("button", { name: "Renew and pay online" }),
    ).toBeDisabled();
  });
  it("does not open the gateway when the server rejects changed plan terms", async () => {
    mocks.invoke.mockResolvedValue({ data: { error: "The plan has changed" } });
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Pay and renew" }));
    await screen.findByText("The plan has changed");
    expect(mocks.pay).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Pay and renew" })).toBeEnabled();
  });
});
