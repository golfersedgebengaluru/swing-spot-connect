import { releaseBookingCredit } from "../_shared/booking-credit.ts";
import { refundCheckoutPayment, holdForOrder, releaseHold } from "../_shared/app-availability.ts";

// deno-lint-ignore no-explicit-any
type Admin = any;
export async function settleCreditCheckout(admin: Admin, orderId: string, paymentId: string | null) {
  const { data: credit, error: lookupError } = await admin.from("booking_credit_checkouts").select("*").eq("order_ref", orderId).maybeSingle();
  if (lookupError) throw new Error("Credit payment lookup failed");
  if (!credit) return null;
  const { data: pending, error: pendingError } = await admin.from("pending_bookings").select("*").eq("razorpay_order_id", orderId).maybeSingle();
  if (pendingError || !pending) throw new Error("Pending credit booking not found");
  const { data: result, error } = await admin.rpc("finalize_credit_booking", { p_order: orderId, p_payment: paymentId });
  if (error) throw new Error(error.message);
  if (!result?.unavailable) {
    if (!result?.booking?.id) throw new Error("Credit booking was not confirmed");
    if (pending.bay_id !== result.booking.bay_id) {
      const { data: bay } = await admin.from("bays").select("name").eq("id", result.booking.bay_id).maybeSingle();
      pending.bay_id = result.booking.bay_id;
      pending.bay_name = bay?.name ?? pending.bay_name;
    }
    return { row: pending, booking: result.booking, alreadyFinalized: !!result.already_finalized, unavailable: false, refunded: false };
  }

  // Claim compensation once, before contacting a provider. A crashed or
  // ambiguous gateway response stays visible to staff; never auto-send twice.
  const { data: claim, error: claimError } = await admin.from("booking_credit_checkouts")
    .update({ resolution: "unavailable", refund_claimed_at: new Date().toISOString(), status: "released" })
    .eq("id", credit.id).is("resolution", null).select("id").maybeSingle();
  if (claimError) throw new Error("Could not record the credit payment outcome");
  let refunded = pending.status === "refunded";
  if (claim && Number(credit.gateway_amount) > 0) {
    const { data: request, error: requestError } = await admin.from("customer_refund_requests").insert({
      customer_id: credit.customer_id, city: credit.city, currency: credit.currency,
      amount: credit.gateway_amount, source_type: "checkout", source_id: credit.id,
      payment_reference: paymentId,
    }).select("id").single();
    if (requestError) throw new Error("Could not record the refund request; staff review is required");
    const refund = await refundCheckoutPayment(admin, {
      city: pending.city, gateway: pending.payment_gateway, orderId, paymentId,
      amount: Number(credit.gateway_amount), notes: { reason: "credit_or_slot_unavailable", order_id: orderId },
    });
    refunded = refund.ok;
    if (refund.ok) {
      const { error: updateError } = await admin.from("customer_refund_requests").update({
        status: "completed", completed_at: new Date().toISOString(), payment_method: pending.payment_gateway,
        completion_reference: `Automatic return for ${orderId}`,
      }).eq("id", request.id);
      if (updateError) console.error("Gateway accepted refund; completion record needs staff review:", request.id);
    }
  }
  if (claim) {
    await releaseBookingCredit(admin, credit.id);
    await releaseHold(admin, await holdForOrder(admin, orderId));
    await admin.from("pending_bookings").update({ status: refunded ? "refunded" : "failed", error_message: Number(credit.gateway_amount) > 0 && !refunded ? "Booking could not be confirmed; credit released and external refund awaiting staff" : "Booking could not be confirmed; credit released" }).eq("id", pending.id);
  }
  return { row: pending, booking: null, alreadyFinalized: false, unavailable: true, refunded };
}