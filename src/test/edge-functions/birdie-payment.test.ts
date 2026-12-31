import { describe, it, expect, vi } from "vitest";
import { verifiedPurchasePayment } from "../../../supabase/functions/_shared/purchase-payment";
import type { PendingCheckout } from "../../../supabase/functions/_shared/checkout-finalize";
const pending: PendingCheckout = {
  table: "pending_purchases",
  city: "Bengaluru",
  gateway: "razorpay",
  row: { razorpay_order_id: "order_1", package_price: 30000, currency: "INR" },
};
function admin() {
  const q = {
    select: () => q,
    eq: vi.fn(() => q),
    is: () => q,
    maybeSingle: async () => ({
      data: {
        id: "g",
        name: "razorpay",
        api_key: "test",
        api_secret: "test",
        is_active: false,
      },
    }),
  };
  return { from: () => q, q };
}
const proof = {
  id: "pay_1",
  order_id: "order_1",
  amount: 3000000,
  currency: "INR",
  status: "captured",
};
const fetchProof = (body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body)));
describe("Birdie captured payment verification", () => {
  it("uses the recorded gateway even after deactivation", async () => {
    const a = admin();
    expect(
      await verifiedPurchasePayment(
        a,
        pending,
        "pay_1",
        fetchProof(proof) as typeof fetch,
      ),
    ).toBe("pay_1");
    expect(a.q.eq).not.toHaveBeenCalledWith("is_active", true);
  });
  it("recovers a captured payment without a popup callback", async () => {
    expect(
      await verifiedPurchasePayment(
        admin(),
        pending,
        null,
        fetchProof({
          items: [{ ...proof, status: "failed" }, proof],
        }) as typeof fetch,
      ),
    ).toBe("pay_1");
  });
  it.each([
    { ...proof, status: "authorized" },
    { ...proof, order_id: "another" },
    { ...proof, amount: 1 },
    { ...proof, currency: "USD" },
  ])("rejects unpaid or mismatched evidence %j", async (body) => {
    await expect(
      verifiedPurchasePayment(
        admin(),
        pending,
        "pay_1",
        fetchProof(body) as typeof fetch,
      ),
    ).rejects.toThrow();
  });
});
