import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3";
import {
  bookingCharge,
  bookingDurationMinutes,
  couponDiscount,
  isLocalDateOfStart,
} from "../_shared/checkout-pricing.ts";
import { cityBookingMode, loadBay, PAYMENT_HOLD_MINUTES, releaseHold, reserveBay } from "../_shared/app-availability.ts";
import { customerOpeningHoursError } from "../_shared/opening-hours.ts";
import { cashfreeCustomerId, cashfreeCustomerPhone, createCashfreeOrder, newCashfreeOrderId } from "../_shared/cashfree.ts";
import { cashfreeCreds, type CheckoutGatewayName, loadCheckoutGateway } from "../_shared/gateway-credentials.ts";
import { safeAppRedirect } from "../_shared/app-origins.ts";
import { memberAgeConsentAllowed } from "../_shared/age-consent.ts";
import { validateHeadcount } from "../_shared/booking-headcount.ts";
import { reserveBookingCredit, releaseBookingCredit } from "../_shared/booking-credit.ts";
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const responseCors = { ...corsHeaders, "Access-Control-Allow-Methods": "POST, OPTIONS" };

const MAX_BODY_BYTES = 10_000;

const Coupon = z.object({
  coupon_code: z.string().trim().min(1).max(64).optional(),
  coupon_session_id: z.string().max(100).optional(),
});

// Callers describe WHAT they are buying; the price, payment account and the
// pending checkout record are all derived here from server-side records.
// The city's chosen gateway (Razorpay or Cashfree) takes the payment; the
// function keeps its original name so published pages keep working.
const BookingOrder = Coupon.extend({
  purpose: z.literal("booking"),
  bay_id: z.string().uuid(),
  start_time: z.string().datetime({ offset: true }),
  duration_minutes: z.number().int().positive().max(24 * 60),
  session_type: z.string().min(1).max(50),
  num_players: z.number().int().min(1).max(6).optional(),
  use_credit: z.boolean().optional(),
  request_id: z.string().uuid().optional(),
  local_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guest: z.object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(255),
    phone: z.string().trim().min(5).max(30),
  }).optional(),
});

const HourPackageOrder = Coupon.extend({
  purpose: z.literal("hour_package"),
  package_id: z.string().uuid(),
});

const BirdieRenewal = z.object({
  purpose: z.literal("birdie_renewal"), product_id: z.string().uuid(),
  expected_price: z.number().positive(), expected_hours: z.number().int().positive(),
  expected_months: z.number().int().min(1).max(60),
});
const ReleaseCredit = z.object({ purpose: z.literal("release_credit"), request_id: z.string().uuid() });
const OrderSchema = z.discriminatedUnion("purpose", [BookingOrder, HourPackageOrder, BirdieRenewal, ReleaseCredit]);

// Errors are returned with 200 so the browser can show the message (project convention).
const json = (payload: unknown, _status = 200) =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: { ...responseCors, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: responseCors });

  // Set once a slot is held so the catch below can free it.
  let releaseHeldSlot: (() => Promise<void>) | null = null;
  let paymentHoldId: string | null = null;
  let releaseCredit: (() => Promise<void>) | null = null;
  let reservedCreditId: string | null = null;
  let creditAmount = 0;
  try {
    if (Number(req.headers.get("content-length") || 0) > MAX_BODY_BYTES) {
      return json({ error: "Request body too large" }, 413);
    }

    const parsed = OrderSchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: "Invalid request", details: parsed.error.issues }, 400);
    const order = parsed.data;

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    releaseHeldSlot = () => releaseHold(admin, paymentHoldId);

    // Guests may create booking orders; everything else requires a signed-in member.
    const authHeader = req.headers.get("Authorization");
    let user: { id: string; email?: string; user_metadata?: Record<string, unknown>; is_anonymous?: boolean } | null = null;
    if (authHeader?.startsWith("Bearer ")) {
      const authClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data } = await authClient.auth.getUser();
      user = data.user && !data.user.is_anonymous ? data.user : null;
    }

    if (order.purpose === "release_credit") {
      if (!user) return json({ error: "Sign in required" });
      const { data: credit } = await admin.from("booking_credit_checkouts").select("id, customer_id").eq("id", order.request_id).maybeSingle();
      if (!credit || credit.customer_id !== user.id) return json({ error: "Checkout not found" });
      await releaseBookingCredit(admin, credit.id);
      return json({ released: true });
    }

    if (user) {
      if (!await memberAgeConsentAllowed(admin, user.id)) {
        return json({ error: "Please complete the age and policy check in your account before making a payment." }, 403);
      }
    }

    const applyCoupon = async (total: number) => {
      if (!("coupon_code" in order) || !order.coupon_code) return 0;
      const { data, error } = await admin.rpc("validate_coupon", {
        p_code: order.coupon_code,
        p_user_id: user?.id ?? null,
        p_session_id: user ? null : order.coupon_session_id ?? null,
      });
      if (error) throw new Error("Coupon check failed");
      if (!data?.valid) throw new CheckoutError(data?.error || "Invalid coupon code");
      return couponDiscount(data, total);
    };

    let city: string;
    let currency: string;
    let amount: number;
    let notes: Record<string, string>;
    let stashPending: (orderId: string, gateway: string) => PromiseLike<{ error: { message: string } | null }>;
    // Who is paying — Cashfree requires a phone number for every order.
    let payer: { userId: string | null; name: string | null; email: string | null; phone: string | null };
    const memberPayer = async () => {
      if (!user) throw new CheckoutError("Sign in required");
      const { data: p } = await admin.from("profiles").select("display_name, phone").eq("user_id", user.id).maybeSingle();
      return {
        userId: user.id,
        name: p?.display_name || (user.user_metadata?.display_name as string | undefined) || null,
        email: user.email ?? null,
        phone: p?.phone ?? null,
      };
    };
    // Any failure before the pending record exists must free the held slot.
    const failWithHoldReleased = async (payload: unknown, status: number) => {
      await releaseHold(admin, paymentHoldId);
      if (releaseCredit) await releaseCredit();
      paymentHoldId = null;
      return json(payload, status);
    };

    if (order.purpose === "booking") {
      if (order.use_credit && (!user || !order.request_id)) return json({ error: "Sign in and start a new credit checkout" });
      const numPlayers = validateHeadcount(order.num_players, order.session_type);
      if (!user && !order.guest) return json({ error: "Guest contact details are required" }, 400);
      let bay = await loadBay(admin, order.bay_id);
      if (!bay || !bay.is_active) return json({ error: "This bay is not available" }, 400);
      if (!isLocalDateOfStart(order.local_date, order.start_time)) return json({ error: "Booking date does not match the selected time" }, 400);
      const startMs = Date.parse(order.start_time);
      const endTime = new Date(startMs + order.duration_minutes * 60_000).toISOString();
      const startTime = new Date(startMs).toISOString();
      if (bookingDurationMinutes(startTime, endTime) !== order.duration_minutes) return json({ error: "Invalid booking duration" }, 400);

      const { data: dayType, error: dayTypeError } = await admin.rpc("booking_rate_day_type", {
        p_bay_id: bay.id,
        p_start_time: startTime,
      });
      if (dayTypeError || !dayType) return json({ error: "Price not available for this selection." }, 400);
      const { data: price } = await admin
        .from("bay_pricing")
        .select("price_per_hour, currency")
        .eq("city", bay.city).eq("bay_type", bay.bay_type).eq("day_type", dayType).eq("session_type", order.session_type)
        .order("id").limit(1).maybeSingle();
      if (!price) return json({ error: "Price not available for this selection." }, 400);

      // Checkout is customer-only: the time must be inside the bay's opening hours
      // (holidays, off days, day-specific and extended hours). Staff use walk-ins.
      const bookingMode = await cityBookingMode(admin, bay.city);
      const hoursError = await customerOpeningHoursError(admin, {
        bayId: bay.id, startIso: startTime, endIso: endTime, timeZone: bookingMode.timezone, userId: user?.id ?? null,
      });
      if (hoursError) return json({ error: hoursError }, 400);

      const total = Number(price.price_per_hour) * (order.duration_minutes / 60);
      const charge = bookingCharge(Number(price.price_per_hour), order.duration_minutes, await applyCoupon(total));
      if (charge.amount <= 0) return json({ error: "Price not available for this selection." }, 400);

      if (order.use_credit && user && order.request_id) {
        const credit = await reserveBookingCredit(admin, {
          customerId: user.id, requestId: order.request_id, city: bay.city,
          currency: price.currency || "INR", total: charge.amount,
          payload: { bay_id: order.bay_id, start_time: startTime, end_time: endTime, session_type: order.session_type, num_players: numPlayers, coupon_code: order.coupon_code ?? null },
        });
        if (!credit.new) {
          if (credit.status === "consumed" && credit.booking_id) return json({ gateway: "customer_credit", order_id: credit.order_ref, booking_id: credit.booking_id, credit_amount: credit.credit_amount });
          return json({ error: "This checkout has already started. Check My Bookings before trying again." });
        }
        reservedCreditId = credit.id;
        releaseCredit = () => releaseBookingCredit(admin, credit.id);
        creditAmount = Number(credit.credit_amount);
      }

      // App-calendar cities hold a free bay of this type for the payment window.
      if (bookingMode.source === "app") {
        const reservation = await reserveBay(admin, {
          bay, exact: false, start: startTime, end: endTime, holdMinutes: PAYMENT_HOLD_MINUTES,
        });
        if (!reservation) return failWithHoldReleased({ error: "This time is no longer available. Please pick another slot." }, 409);
        paymentHoldId = reservation.hold_id;
        if (reservation.bay_id !== bay.id) bay = (await loadBay(admin, reservation.bay_id)) ?? bay;
      }
      const heldBay = bay;

      city = heldBay.city;
      currency = price.currency || "INR";
      amount = Math.round((charge.amount - creditAmount) * 100) / 100;
      notes = { bay: heldBay.name, city, date: order.local_date, duration: `${order.duration_minutes / 60}h`, session_type: order.session_type };
      const common = {
        city, bay_id: heldBay.id, bay_name: heldBay.name, start_time: startTime, end_time: endTime,
        duration_minutes: order.duration_minutes, session_type: order.session_type,
        num_players: numPlayers,
        amount: charge.amount, currency, coupon_code: order.coupon_code ?? null,
        discount_amount: charge.discount, original_amount: charge.total,
      };
      if (user) {
        payer = await memberPayer();
        const member = user;
        stashPending = (orderId, gateway) => admin.from("pending_bookings").insert({
          ...common, razorpay_order_id: orderId, payment_gateway: gateway, user_id: member.id,
          display_name: payer.name || member.email || null,
        });
      } else {
        const guest = order.guest;
        if (!guest) return failWithHoldReleased({ error: "Guest details are required" }, 400);
        payer = { userId: null, name: guest.name, email: guest.email, phone: guest.phone };
        stashPending = (orderId, gateway) => admin.from("pending_guest_bookings").insert({ ...common, razorpay_order_id: orderId, payment_gateway: gateway, guest_name: guest.name, guest_email: guest.email, guest_phone: guest.phone });
      }
    } else if (order.purpose === "birdie_renewal") {
      if (!user) return json({ error: "Please sign in to buy or renew a Birdie membership" });
      const [{ data: product }, { data: profile }] = await Promise.all([
        admin.from("products").select("id,name,city,price,membership_hours,membership_validity_months,member_category_key,item_type,in_stock,gst_rate,hsn_code,sac_code").eq("id",order.product_id).maybeSingle(),
        admin.from("profiles").select("preferred_city").eq("user_id",user.id).maybeSingle(),
      ]);
      if (!profile?.preferred_city) return json({ error: "Please set your preferred city before buying a Birdie membership" });
      const { data: category } = await admin.from("member_categories").select("key").eq("key", "birdie").eq("active", true).maybeSingle();
      if (!category) return json({ error: "Birdie membership is not available. Please contact the centre." });
      if (!product || !product.in_stock || product.item_type !== "service" || product.member_category_key !== "birdie" || product.city !== profile.preferred_city || !product.membership_validity_months || !product.membership_hours) return json({ error: "This city's Birdie plan is not available. Please contact the centre." });
      if (Number(product.price)!==order.expected_price || Number(product.membership_hours)!==order.expected_hours || product.membership_validity_months!==order.expected_months) return json({ error: "The plan has changed. Refresh your profile and review the new terms before paying." });
      city=product.city; amount=Number(product.price);
      const { data: bay } = await admin.from("bays").select("currency").eq("city",city).eq("is_active",true).order("id").limit(1).maybeSingle();
      if (!bay) return json({ error: "This centre is not available" });
      currency=bay.currency || "INR";
      const [{ data: billing }, { data: years }] = await Promise.all([
        admin.from("gst_profiles").select("city").eq("city",city).maybeSingle(),
        admin.from("financial_years").select("id").eq("is_active",true).or(`city.eq.${city},city.is.null`).limit(1),
      ]);
      if (!billing || !years?.length) return json({ error: "The centre needs to complete its invoice settings before online membership purchases." });
      payer=await memberPayer();
      notes={type:"birdie_renewal",city,label:product.name,user_id:user.id};
      stashPending=(orderId,gateway)=>admin.from("pending_purchases").insert({
        user_id:user.id,razorpay_order_id:orderId,payment_gateway:gateway,package_hours:product.membership_hours,
        package_price:amount,package_label:product.name,currency,city,status:"pending",
        membership_validity_months:product.membership_validity_months,product_snapshot:product,
      });
    } else {
      if (!user) return json({ error: "Please sign in to buy hours" }, 401);
      const [{ data: pkg }, { data: profile }] = await Promise.all([
        admin.from("hour_packages").select("id, hours, price, currency, label, is_active, membership_validity_months").eq("id", order.package_id).maybeSingle(),
        admin.from("profiles").select("preferred_city").eq("user_id", user.id).maybeSingle(),
      ]);
      if (!pkg || !pkg.is_active) return json({ error: "This package is not available" }, 400);
      if (!profile?.preferred_city) return json({ error: "Please set your preferred city in your profile before purchasing." }, 400);
      const price = Number(pkg.price);
      const discount = await applyCoupon(price);
      amount = Math.max(0, price - discount);
      if (amount <= 0) return json({ error: "Price not available for this package." }, 400);
      city = profile.preferred_city;
      currency = pkg.currency || "INR";
      notes = { type: "hour_package", hours: String(pkg.hours), label: pkg.label || "", user_id: user.id };
      payer = await memberPayer();
      stashPending = (orderId, gateway) => admin.from("pending_purchases").insert({
        user_id: payer.userId, razorpay_order_id: orderId, payment_gateway: gateway, package_hours: pkg.hours, package_price: pkg.price,
        package_label: pkg.label || `${pkg.hours}h Package`, currency, city, status: "pending",
        // Snapshot the validity so later package edits cannot change what this buyer got.
        membership_validity_months: pkg.membership_validity_months ?? null,
      });
    }

    if (reservedCreditId && amount === 0) {
      const orderId = `credit_${reservedCreditId}`;
      const { error: linked } = await admin.from("booking_credit_checkouts").update({ order_ref: orderId }).eq("id", reservedCreditId);
      const { error: stashed } = linked ? { error: linked } : await stashPending(orderId, "customer_credit");
      if (stashed) return failWithHoldReleased({ error: "Could not start credit booking" }, 500);
      if (paymentHoldId) await admin.from("bay_holds").update({ razorpay_order_id: orderId }).eq("id", paymentHoldId);
      const response = await fetch(`${supabaseUrl}/functions/v1/calendar-sync`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
        body: JSON.stringify({ action: "finalize_pending_member_booking", razorpay_order_id: orderId }),
      });
      const result = await response.json();
      if (!response.ok || result.error || !result.booking?.id) return failWithHoldReleased({ error: result.error || "Credit booking could not be confirmed. Check My Bookings before retrying." }, 500);
      releaseCredit = null;
      return json({ gateway: "customer_credit", order_id: orderId, booking_id: result.booking.id, credit_amount: creditAmount, charge_amount: 0 });
    }

    const gateway = await loadCheckoutGateway(admin, city, { userId: user?.id ?? null });
    if (!gateway) return failWithHoldReleased({ error: "Online payment isn't set up for this city yet" }, 400);

    let orderId: string;
    let checkout: Record<string, unknown>;
    if (gateway.name === "cashfree") {
      const phone = cashfreeCustomerPhone(payer.phone);
      if (!phone) {
        return failWithHoldReleased({
          error: payer.userId
            ? "Please add your mobile number in your profile before paying online."
            : "Please enter a valid mobile number.",
        }, 400);
      }
      orderId = newCashfreeOrderId();
      const created = await createCashfreeOrder(cashfreeCreds(gateway), {
        orderId,
        amount,
        currency,
        customer: { id: cashfreeCustomerId(payer.userId, phone), phone, name: payer.name, email: payer.email },
        note: Object.values(notes).filter(Boolean).join(" · "),
        tags: { city, purpose: order.purpose },
        notifyUrl: `${supabaseUrl}/functions/v1/cashfree-webhook`,
        returnUrl: returnUrlFor(req.headers.get("origin"), order.purpose === "booking" ? "/book" : order.purpose === "birdie_renewal" ? "/profile" : "/dashboard"),
        // Cashfree's shortest allowed expiry; a payment after the slot hold ends is refunded if the slot is gone.
        expiresAt: new Date(Date.now() + 16 * 60_000).toISOString(),
      });
      if (!created.ok) {
        console.error("Cashfree order creation failed — HTTP", created.status);
        return failWithHoldReleased({ error: "Failed to create payment order" }, 500);
      }
      checkout = {
        gateway: "cashfree", order_id: orderId, payment_session_id: created.paymentSessionId,
        mode: gateway.testMode ? "sandbox" : "production", currency, charge_amount: amount,
      };
    } else {
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Basic ${btoa(`${gateway.keyId}:${gateway.keySecret}`)}` },
        body: JSON.stringify({
          amount: Math.round(amount * 100),
          currency,
          receipt: `${order.purpose === "booking" ? "booking" : "hours"}_${Date.now()}`,
          notes,
        }),
      });
      if (!rzpRes.ok) {
        await rzpRes.text();
        console.error("Razorpay order creation failed — HTTP", rzpRes.status);
        return failWithHoldReleased({ error: "Failed to create Razorpay order" }, 500);
      }
      const rzpOrder = await rzpRes.json();
      orderId = rzpOrder.id;
      checkout = {
        gateway: "razorpay", order_id: rzpOrder.id, amount: rzpOrder.amount, currency: rzpOrder.currency,
        key_id: gateway.keyId, charge_amount: amount,
      };
    }

    // The pending record is what the payment alert finalizes; without it no payment may be taken.
    if (reservedCreditId) {
      const { error } = await admin.from("booking_credit_checkouts").update({ order_ref: orderId }).eq("id", reservedCreditId);
      if (error) return failWithHoldReleased({ error: "Could not link credit payment" }, 500);
    }
    const { error: stashErr } = await stashPending(orderId, gateway.name);
    if (stashErr) {
      console.error("create-razorpay-order pending record failed:", stashErr.message);
      return failWithHoldReleased({ error: "Could not start payment. Please try again." }, 500);
    }
    if (paymentHoldId) {
      await admin.from("bay_holds").update({ razorpay_order_id: orderId }).eq("id", paymentHoldId);
    }

    return json({ ...checkout, credit_amount: creditAmount, ...(paymentHoldId || reservedCreditId ? { hold_minutes: PAYMENT_HOLD_MINUTES } : {}) });
  } catch (err) {
    if (paymentHoldId && releaseHeldSlot) await releaseHeldSlot().catch(() => {});
    if (releaseCredit) await releaseCredit().catch(() => {});
    if (err instanceof CheckoutError) return json({ error: err.message }, 400);
    if (err instanceof Error && /credit|Checkout request/i.test(err.message)) return json({ error: err.message });
    console.error("create-razorpay-order error:", (err as Error).message);
    return json({ error: "Internal server error" }, 500);
  }
});

class CheckoutError extends Error {}

/** Where Cashfree sends the customer if a payment method leaves the window: the page they paid from, on our own site. */
const returnUrlFor = (origin: string | null, path: string) => safeAppRedirect(`${origin ?? ""}${path}`, path);
