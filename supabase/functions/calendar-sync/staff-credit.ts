import { z } from "https://esm.sh/zod@3";
import { validateHeadcount } from "../_shared/booking-headcount.ts";

const StaffCreditBooking = z.object({
  request_id: z.string().uuid(), user_id_override: z.string().uuid(), bay_id: z.string().uuid(),
  start_time: z.string().datetime({ offset: true }), end_time: z.string().datetime({ offset: true }),
  session_type: z.string(), num_players: z.number().int().min(1).max(6),
  amount: z.number().positive().finite(), credit_amount: z.number().positive().finite(),
  currency: z.string().length(3), gateway_name: z.string().trim().min(1).max(100),
  payment_id: z.string().max(255).nullable().optional(), parent_booking_id: z.string().uuid().nullable().optional(), backdated: z.boolean().optional(),
});

// deno-lint-ignore no-explicit-any
export async function createStaffCreditBooking(admin: any, actorId: string | null, params: unknown) {
  if (!actorId) throw new Error("Administrator sign-in required");
  const p = StaffCreditBooking.parse(params);
  const count = validateHeadcount(p.num_players, p.session_type);
  const { data, error } = await admin.rpc("create_staff_credit_booking", {
    p_actor: actorId, p_request: p.request_id, p_customer: p.user_id_override,
    p_bay: p.bay_id, p_start: new Date(p.start_time).toISOString(), p_end: new Date(p.end_time).toISOString(),
    p_session: p.session_type, p_count: count, p_total: p.amount, p_credit: p.credit_amount,
    p_currency: p.currency, p_method: p.gateway_name, p_reference: p.payment_id ?? null,
    p_parent: p.parent_booking_id ?? null, p_backdated: p.backdated ?? false,
  });
  if (error) throw new Error(error.message);
  if (data?.unavailable) throw new Error(data.reason || "Booking could not be confirmed");
  if (!data?.booking?.id) throw new Error("Credit booking was not saved");
  return data;
}