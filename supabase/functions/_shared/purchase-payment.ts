import {
  cashfreeCreds,
  loadGatewayCredentials,
} from "./gateway-credentials.ts";
import { fetchCashfreeOrderPayment } from "./cashfree.ts";
import type { PendingCheckout } from "./checkout-finalize.ts";

/** Every purchase completion uses captured gateway evidence, never popup claims or placeholder refs. */
export async function verifiedPurchasePayment(
  admin: Parameters<typeof loadGatewayCredentials>[0],
  pending: PendingCheckout,
  paymentId: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const creds = await loadGatewayCredentials(
    admin,
    pending.city,
    pending.gateway,
  );
  if (!creds) throw new Error("Payment account unavailable");
  const orderId = pending.row.razorpay_order_id;
  if (pending.gateway === "cashfree") {
    const proof = await fetchCashfreeOrderPayment(
      cashfreeCreds(creds),
      orderId,
      fetchImpl,
    );
    if (
      !proof.paid ||
      !proof.paymentId ||
      (paymentId && paymentId !== proof.paymentId)
    )
      throw new Error("Payment is not captured yet");
    const res = await fetchImpl(
      `${creds.testMode ? "https://sandbox.cashfree.com" : "https://api.cashfree.com"}/pg/orders/${encodeURIComponent(orderId)}`,
      {
        headers: {
          "x-client-id": creds.keyId,
          "x-client-secret": creds.keySecret,
          "x-api-version": "2023-08-01",
        },
      },
    );
    const order = res.ok ? await res.json() : null;
    if (
      !order ||
      Number(order.order_amount) !== Number(pending.row.package_price) ||
      order.order_currency !== pending.row.currency
    )
      throw new Error("Payment amount does not match purchase");
    return proof.paymentId;
  }
  const headers = {
    Authorization: `Basic ${btoa(`${creds.keyId}:${creds.keySecret}`)}`,
  };
  const url = paymentId
    ? `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`
    : `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`;
  const res = await fetchImpl(url, { headers });
  if (!res.ok) throw new Error("Could not verify payment");
  const body = await res.json();
  const payment = paymentId
    ? body
    : body.items?.find((p: { status: string }) => p.status === "captured");
  if (!payment || payment.status !== "captured" || payment.order_id !== orderId)
    throw new Error("Payment is not captured yet");
  if (
    Number(payment.amount) !==
      Math.round(Number(pending.row.package_price) * 100) ||
    payment.currency !== pending.row.currency
  )
    throw new Error("Payment amount does not match purchase");
  return payment.id;
}
