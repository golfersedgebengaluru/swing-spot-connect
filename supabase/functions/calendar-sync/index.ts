import { z } from "npm:zod@3.25.76";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isServiceRoleToken } from "../_shared/trusted-caller.ts";
import { customerOpeningHoursError } from "../_shared/opening-hours.ts";
import { icsLinkLifetimeSeconds } from "../_shared/ics-link.ts";
import { bookingDurationMinutes } from "../_shared/checkout-pricing.ts";
import { memberAgeConsentAllowed } from "../_shared/age-consent.ts";
import { headcountDescription, validateHeadcount } from "../_shared/booking-headcount.ts";
import { resolveProfileDisplayName } from "./profile-lookup.ts";
import { resolveCorporateTag } from "./corporate-tag.ts";
import {
  sendBookingConfirmedNotifications,
  type BookingNotificationHelpers,
} from "../_shared/booking-notifications.ts";
import { sendWhatsAppNotification } from "../_shared/whatsapp-sender.ts";
import { recordRefund } from "../_shared/revenue-ledger.ts";
import { enrichBookingTimezones } from "./booking-timezones.ts";
import { cancelPaidBooking } from "./atomic-cancellation.ts";
import { settleCreditCheckout } from "./credit-checkout.ts";
import { linkedCancellationResult } from "./cancel-linked-booking.ts";
import { createStaffCreditBooking } from "./staff-credit.ts";
import {
  applyBlockoutMirrorPlan,
  blockoutMirrorStore,
  type EventBody,
  type GoogleEventsPort,
  loadBlockoutMirrorInputs,
  planBlockoutMirror,
} from "./blockout-mirror.ts";
import {
  busyRanges,
  candidateBayIds,
  cityBookingMode,
  computeSlots,
  holdForOrder,
  INSERT_HOLD_MINUTES,
  loadBay,
  memberHoursForBay,
  refundCheckoutPayment,
  releaseHold,
  reserveBay,
} from "../_shared/app-availability.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Job failure logging is handled via console.error throughout the function

// Google Calendar API helpers
async function getAccessToken(serviceAccountKey: any): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = btoa(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = btoa(
    JSON.stringify({
      iss: serviceAccountKey.client_email,
      scope: "https://www.googleapis.com/auth/calendar",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    })
  );

  const pemContents = serviceAccountKey.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\n/g, "");
  const binaryKey = Uint8Array.from(atob(pemContents), (c) => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    binaryKey,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signInput = new TextEncoder().encode(`${header}.${payload}`);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cryptoKey, signInput);
  const signatureB64 = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const jwt = `${header}.${payload}.${signatureB64}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  });

  const tokenData = await tokenRes.json();
  if (!tokenRes.ok) throw new Error(`Token error: ${JSON.stringify(tokenData)}`);
  return tokenData.access_token;
}

async function listEvents(
  accessToken: string,
  calendarId: string,
  timeMin: string,
  timeMax: string
) {
  const url = new URL(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`
  );
  url.searchParams.set("timeMin", timeMin);
  url.searchParams.set("timeMax", timeMax);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "250");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Calendar list error: ${JSON.stringify(data)}`);
  return data.items || [];
}

async function createEvent(
  accessToken: string,
  calendarId: string,
  summary: string,
  startTime: string,
  endTime: string,
  timeZone: string,
  description?: string
) {
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary,
        description,
        start: { dateTime: startTime, timeZone },
        end: { dateTime: endTime, timeZone },
      }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(`Calendar create error: ${JSON.stringify(data)}`);
  return data;
}

async function updateEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  summary: string,
  description?: string
) {
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ summary, description }),
    }
  );
  const data = await res.json();
  if (!res.ok) throw new Error(`Calendar update error: ${JSON.stringify(data)}`);
  return data;
}

async function patchEventTimes(token: string, calendar: string, event: string, start: string, end: string, timezone: string) {
  const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar)}/events/${encodeURIComponent(event)}`, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ start: { dateTime: start, timeZone: timezone }, end: { dateTime: end, timeZone: timezone } }) });
  if (!response.ok) throw new Error("Google Calendar update failed");
}

/** Read and patch only headcount metadata, never the event's time or billing. */
async function refreshBookingHeadcount(admin: ReturnType<typeof createAdminClient>, token: string, bookingId: string): Promise<{ description: string } | undefined> {
  const { data: booking, error } = await admin.from("bookings").select("id, city, bay_id, session_type, num_players, calendar_event_id, parent_booking_id").eq("id", bookingId).maybeSingle();
  if (error) throw error;
  if (!booking) throw new Error("Booking not found");
  if (booking.parent_booking_id) return refreshBookingHeadcount(admin, token, booking.parent_booking_id);
  if (!booking.calendar_event_id) return;
  const calendar = await resolveCalendarEmail(admin, { bay_id: booking.bay_id, city: booking.city });
  if (!calendar) throw new Error("Calendar is not configured");
  const { data: children, error: childError } = await admin.from("bookings").select("id, parent_booking_id, session_type, num_players, status").eq("parent_booking_id", booking.id);
  if (childError) throw childError;
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar)}/events/${encodeURIComponent(booking.calendar_event_id)}`;
  const existing = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!existing.ok) throw new Error(`Calendar read [${existing.status}]: ${await existing.text()}`);
  const event = await existing.json();
  const description = headcountDescription(event.description, booking, children ?? []);
  if (description !== event.description) {
    const patched = await fetch(url, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ description }) });
    if (!patched.ok) throw new Error(`Calendar update [${patched.status}]: ${await patched.text()}`);
    await patched.text();
  }
  return { description };
}

async function refreshParentHeadcount(admin: ReturnType<typeof createAdminClient>, token: string, parentId: string | null | undefined): Promise<string | null> {
  if (!parentId) return null;
  try { await refreshBookingHeadcount(admin, token, parentId); return null; }
  catch (error) { console.error("Parent calendar headcount refresh failed:", (error as Error).message); return "Booking saved, but the parent calendar headcount needs a retry."; }
}

/**
 * Removes a Google Calendar event so the slot is freed.
 *
 * We use DELETE because PATCH-ing `status: "cancelled"` on a non-recurring
 * event returns 200 OK but does NOT remove the event from the calendar grid
 * (the slot stays blocked and the event remains visible). DELETE is the
 * documented way to remove an event.
 *
 * If the service account only has Writer (not "Make changes and manage
 * sharing") and DELETE is rejected with 403, fall back to PATCH so older
 * deployments keep working. 404/410 mean the event is already gone — benign.
 */
async function deleteEvent(accessToken: string, calendarId: string, eventId: string) {
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${eventId}`;
  const delRes = await fetch(url, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (delRes.ok || delRes.status === 204) return;
  if (delRes.status === 404 || delRes.status === 410) return; // already gone — benign

  if (delRes.status === 403) {
    // Fallback for calendars where the service account only has Writer access.
    const patchRes = await fetch(url, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status: "cancelled" }),
    });
    if (patchRes.ok) return;
    if (patchRes.status === 404 || patchRes.status === 410) return;
    const pData = await patchRes.text();
    throw new Error(`Calendar cancel error [${patchRes.status}] (patch fallback): ${pData}`);
  }

  const data = await delRes.text();
  throw new Error(`Calendar delete error [${delRes.status}]: ${data}`);
}

// Google Calendar events API for the view-only block-out copies.
function googleEventsPort(accessToken: string): GoogleEventsPort {
  const base = (calendar: string) => `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar)}/events`;
  const headers = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };
  return {
    async insert(calendar: string, body: EventBody) {
      const res = await fetch(base(calendar), { method: "POST", headers, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(`Calendar create error [${res.status}]: ${JSON.stringify(data)}`);
      return data.id as string;
    },
    async patch(calendar: string, eventId: string, body: EventBody) {
      const res = await fetch(`${base(calendar)}/${encodeURIComponent(eventId)}`, { method: "PATCH", headers, body: JSON.stringify(body) });
      if (res.status === 404 || res.status === 410) { await res.body?.cancel(); return "missing" as const; }
      const data = await res.json();
      if (!res.ok) throw new Error(`Calendar update error [${res.status}]: ${JSON.stringify(data)}`);
      // A copy someone deleted on Google comes back as cancelled; recreate it.
      return data.status === "cancelled" ? "missing" as const : "ok" as const;
    },
    remove: (calendar: string, eventId: string) => deleteEvent(accessToken, calendar, eventId),
  };
}

async function cancelBookingCalendarEvent(
  adminClient: ReturnType<typeof createAdminClient>,
  accessToken: string,
  booking: any,
): Promise<string | null> {
  if (!booking?.calendar_event_id) return null;

  const calendarEmail = await resolveCalendarEmail(adminClient, {
    bay_id: booking.bay_id ?? null,
    city: booking.city ?? null,
  });
  if (!calendarEmail) {
    return "No calendar configured for this booking's bay/city";
  }

  try {
    await deleteEvent(accessToken, calendarEmail, booking.calendar_event_id);
    await adminClient.from("bookings").update({ calendar_event_id: null }).eq("id", booking.id);
    return null;
  } catch (e) {
    const message = (e as Error).message;
    console.error(`Failed to cancel calendar event for booking ${booking.id}:`, message);
    return message;
  }
}

async function repairCancelledBookingCalendarEvent(
  adminClient: ReturnType<typeof createAdminClient>,
  accessToken: string,
  bookingId: string,
): Promise<{ success: true; calendar_warning: string | null; already_cancelled: true }> {
  const { data: booking } = await adminClient
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .maybeSingle();

  if (!booking) {
    throw new Error("Booking not found");
  }

  const calendarWarning = await cancelBookingCalendarEvent(adminClient, accessToken, booking);
  return { success: true, calendar_warning: calendarWarning, already_cancelled: true };
}


function createAdminClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

// Resolve a bay's Google Calendar mailbox server-side so clients never need to
// pass `calendar_email` (which is private and revoked from the `anon` role).
// Prefers the bay-specific calendar, falling back to the city-level bay_config.
async function resolveCalendarEmail(
  adminClient: ReturnType<typeof createAdminClient>,
  opts: { bay_id?: string | null; city?: string | null }
): Promise<string | null> {
  if (opts.bay_id) {
    const { data: bay } = await adminClient
      .from("bays")
      .select("calendar_email, city")
      .eq("id", opts.bay_id)
      .maybeSingle();
    if (bay?.calendar_email) return bay.calendar_email as string;
    const cityFromBay = bay?.city || opts.city;
    if (cityFromBay) {
      const { data: cfg } = await adminClient
        .from("bay_config")
        .select("calendar_email")
        .eq("city", cityFromBay)
        .maybeSingle();
      if (cfg?.calendar_email) return cfg.calendar_email as string;
    }
  } else if (opts.city) {
    const { data: cfg } = await adminClient
      .from("bay_config")
      .select("calendar_email")
      .eq("city", opts.city)
      .maybeSingle();
    if (cfg?.calendar_email) return cfg.calendar_email as string;
  }
  return null;
}

// Get admin + city-scoped site-admin user IDs for notifications
async function getAdminAndSiteAdminIds(adminClient: any, city: string, excludeUserId?: string): Promise<string[]> {
  // Get all admins
  const { data: adminRoles } = await adminClient.from("user_roles").select("user_id").eq("role", "admin");
  // Get site_admins assigned to this city
  const { data: siteAdminCities } = await adminClient.from("site_admin_cities").select("user_id").eq("city", city);
  
  const ids = new Set<string>();
  for (const a of adminRoles ?? []) ids.add(a.user_id);
  for (const s of siteAdminCities ?? []) ids.add(s.user_id);
  
  if (excludeUserId) ids.delete(excludeUserId);
  return [...ids];
}

// Send admin email notification to all relevant admins/site-admins.
// Respects the `global_admins_receive_booking_emails` admin_config flag —
// when set to "false", users with the global `admin` role are skipped
// (site-admins for the city still receive the email).
async function notifyAdmins(adminClient: any, adminIds: string[], template: string, subject: string, data: Record<string, any>) {
  let recipientIds = adminIds;
  try {
    const { data: cfg } = await adminClient
      .from("admin_config")
      .select("value")
      .eq("key", "global_admins_receive_booking_emails")
      .maybeSingle();
    const includeGlobalAdmins = (cfg?.value ?? "true") !== "false";
    if (!includeGlobalAdmins) {
      const { data: globalAdmins } = await adminClient
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin");
      const globalAdminSet = new Set((globalAdmins ?? []).map((r: any) => r.user_id));
      recipientIds = adminIds.filter((id) => !globalAdminSet.has(id));
    }
  } catch (e) {
    console.error("Failed to read global_admins_receive_booking_emails flag:", (e as Error).message);
  }

  for (const adminId of recipientIds) {
    try {
      const adminName = await resolveProfileDisplayName(adminClient, adminId, "Admin");
      await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-notification-email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify({
          user_id: adminId,
          template,
          subject,
          data: { ...data, admin_name: adminName },
        }),
      });
    } catch (e) {
      console.error(`Failed to send admin email to ${adminId}:`, (e as Error).message);
    }
  }
}


// Send in-app notification to all relevant admins/site-admins
async function notifyAdminsInApp(adminClient: any, adminIds: string[], title: string, message: string, actionUrl?: string) {
  for (const adminId of adminIds) {
    await adminClient.from("notifications").insert({
      user_id: adminId,
      title,
      message,
      type: "admin",
      ...(actionUrl ? { action_url: actionUrl } : {}),
    });
  }
}

// Wiring for the shared booking-notification module (used by both the browser
// booking flow and the payment-webhook recovery flow).
const bookingNotifyHelpers: BookingNotificationHelpers = {
  resolveDisplayName: (admin, userId, fallback) => resolveProfileDisplayName(admin, userId, fallback),
  getAdminIds: (admin, city, exclude) => getAdminAndSiteAdminIds(admin, city, exclude),
  notifyAdminsInApp: (admin, ids, title, message, actionUrl) =>
    notifyAdminsInApp(admin, ids, title, message, actionUrl),
  notifyAdminsByEmail: (admin, ids, template, subject, data) =>
    notifyAdmins(admin, ids, template, subject, data),
};



// ─── Cancellation of a PAID booking ──────────────────────────────────────────
//
// One routine for both member and admin cancellation, so the two paths can
// never drift apart financially. Three outcomes:
//
//   • hours          — no money moved; the hours ledger already records it.
//   • external_refund — money returned to the original payment method, less the
//                       city's cancellation charge.
//   • advance_credit  — full reversal, invoice cancelled, credit note issued and
//                       the amount parked as customer advance. Store credit
//                       needs an account to sit in, so a walk-in/guest sale
//                       cannot use this outcome — it fails loudly instead of
//                       silently dropping the customer's money.
//
// Every reversal is written by the shared `record_refund` writer: negative
// amount, keyed on the booking so a retry cannot refund twice, capped at the
// original sale.
export interface CancellationDispositionResult {
  reversed: boolean;
  error?: string;
}

async function handleCancellationDisposition(
  adminClient: any,
  booking: any,
  disposition: "advance_credit" | "external_refund" | "hours",
): Promise<CancellationDispositionResult> {
  // Detect paid revenue for this booking (gateway/guest payments only).
  const { data: paidTx } = await adminClient
    .from("revenue_transactions")
    .select("*")
    .eq("booking_id", booking.id)
    .gt("amount", 0)
    .eq("status", "confirmed")
    .in("transaction_type", ["payment", "guest_booking"])
    .maybeSingle();

  if (!paidTx) {
    // Hours-only booking — no money to reverse. The hours refund is recorded in
    // hours_transactions; a zero-value revenue row would be pure noise.
    return { reversed: false };
  }

  const paid = Number(paidTx.amount);

  if (disposition === "external_refund") {
    let feePct = 10;
    const { data: bc } = await adminClient
      .from("bay_config")
      .select("cancellation_fee_pct")
      .eq("city", booking.city)
      .maybeSingle();
    if (bc?.cancellation_fee_pct != null) feePct = Number(bc.cancellation_fee_pct);

    const refundAmount = Math.max(0, +(paid * (1 - feePct / 100)).toFixed(2));

    const res = await recordRefund(adminClient, {
      sourceRef: `booking_cancel_refund:${booking.id}`,
      originalTransactionId: paidTx.id,
      amount: refundAmount,
      description: `Refund (${(100 - feePct).toFixed(0)}% after ${feePct}% cancellation charge) — ${paidTx.description || "Booking cancelled"}`,
      metadata: { disposition: "external_refund", cancellation_fee_pct: feePct, booking_id: booking.id },
    });
    if (res.error) return { reversed: false, error: res.error };
    return { reversed: refundAmount > 0 };
  }

  // ── advance_credit: full reversal parked as customer credit ──
  const customerId = paidTx.user_id;
  if (!customerId) {
    return {
      reversed: false,
      error:
        "This booking was paid as a walk-in/guest sale with no member account, so store credit cannot be held. Refund to the original payment method instead, or create an account for this guest first.",
    };
  }

  const res = await recordRefund(adminClient, {
    sourceRef: `booking_cancel_credit:${booking.id}`,
    originalTransactionId: paidTx.id,
    amount: paid,
    description: `Refund - ${paidTx.description || "Booking cancelled"}`,
    metadata: { disposition: "advance_credit", booking_id: booking.id },
  });
  if (res.error) return { reversed: false, error: res.error };

  // Cancel the linked invoice and issue the credit note document.
  await cancelInvoiceAndIssueCreditNote(adminClient, paidTx, booking.id);

  // Park the money as customer advance — written together with the reversal,
  // never one without the other. Keyed on the booking so a retry cannot
  // double-credit.
  try {
    const { data: existingCredit } = await adminClient
      .from("advance_transactions")
      .select("id")
      .eq("source_type", "credit_note")
      .eq("source_id", booking.id)
      .maybeSingle();

    if (!existingCredit) {
      const { error: advErr } = await adminClient.from("advance_transactions").insert({
        customer_id: customerId,
        amount: paid,
        transaction_type: "credit",
        source_type: "credit_note",
        source_id: booking.id,
        description: `Booking cancellation credit — ${paidTx.description || booking.city}`,
        city: booking.city,
        created_by: null,
      });
      if (advErr) return { reversed: true, error: `Credit note recorded but store credit failed: ${advErr.message}` };
    }
  } catch (e) {
    return { reversed: true, error: `Credit note recorded but store credit failed: ${(e as Error).message}` };
  }

  return { reversed: true };
}


// Cancels the tax invoice raised for a paid booking and issues the matching
// credit note. The money reversal itself is written by the caller through the
// shared refund writer — this function only handles the documents.
async function cancelInvoiceAndIssueCreditNote(adminClient: any, revTx: any, bookingId: string) {
  try {
    // Manual invoice transactions (booking, purchase) are managed by admins
    // directly, so never auto-cancel their documents.
    if (revTx.transaction_type === "booking" || revTx.transaction_type === "purchase") {
      console.log(`Skipping auto credit note for manual invoice transaction (type: ${revTx.transaction_type}) on booking ${bookingId}`);
      return;
    }

    // Find the linked invoice
    const { data: invoice } = await adminClient
      .from("invoices")
      .select("*")
      .eq("revenue_transaction_id", revTx.id)
      .eq("invoice_type", "invoice")
      .neq("status", "cancelled")
      .maybeSingle();

    if (!invoice) {
      // Try finding by booking_id match via revenue_transaction
      // If no invoice found, nothing more to do
      return;
    }

    // 4. Cancel the invoice
    await adminClient
      .from("invoices")
      .update({ status: "cancelled" })
      .eq("id", invoice.id);

    // 5. Get active financial year for credit note numbering
    const { data: fy } = await adminClient
      .from("financial_years")
      .select("*")
      .eq("is_active", true)
      .is("city", null)
      .maybeSingle();

    // Try city-specific FY first
    let effectiveFy = fy;
    if (invoice.city) {
      const { data: cityFy } = await adminClient
        .from("financial_years")
        .select("*")
        .eq("is_active", true)
        .eq("city", invoice.city)
        .maybeSingle();
      if (cityFy) effectiveFy = cityFy;
    }

    if (!effectiveFy) {
      console.error("No active financial year for credit note generation");
      return;
    }

    // 6. Get next credit note number
    const { data: cnData } = await adminClient.rpc("get_next_invoice_number", {
      p_gstin: invoice.business_gstin,
      p_fy_id: effectiveFy.id,
      p_prefix: "CN",
      p_start: 1,
      p_doc_type: "credit_note",
    });
    const cnNumber = (typeof cnData === "string" ? cnData : (cnData as any)) as string | undefined;

    if (!cnNumber) {
      console.error("Failed to generate credit note number");
      return;
    }

    // 7. Create credit note
    const { data: creditNote, error: cnErr } = await adminClient
      .from("invoices")
      .insert({
        invoice_number: cnNumber,
        invoice_date: new Date().toISOString().split("T")[0],
        financial_year_id: effectiveFy.id,
        customer_user_id: invoice.customer_user_id,
        customer_name: invoice.customer_name,
        customer_email: invoice.customer_email,
        customer_phone: invoice.customer_phone,
        customer_gstin: invoice.customer_gstin,
        customer_state: invoice.customer_state,
        customer_state_code: invoice.customer_state_code,
        business_name: invoice.business_name,
        business_gstin: invoice.business_gstin,
        business_address: invoice.business_address,
        business_state: invoice.business_state,
        business_state_code: invoice.business_state_code,
        subtotal: invoice.subtotal,
        cgst_total: invoice.cgst_total,
        sgst_total: invoice.sgst_total,
        igst_total: invoice.igst_total,
        total: invoice.total,
        status: "issued",
        invoice_type: "credit_note",
        credit_note_for: invoice.id,
        payment_method: invoice.payment_method,
        city: invoice.city,
      })
      .select()
      .single();

    if (cnErr) {
      console.error("Failed to create credit note:", cnErr);
      return;
    }

    // 8. Copy line items to credit note
    const { data: lineItems } = await adminClient
      .from("invoice_line_items")
      .select("*")
      .eq("invoice_id", invoice.id);

    if (lineItems?.length && creditNote) {
      await adminClient.from("invoice_line_items").insert(
        lineItems.map((item: any) => ({
          invoice_id: creditNote.id,
          item_name: item.item_name,
          item_type: item.item_type,
          hsn_code: item.hsn_code,
          sac_code: item.sac_code,
          quantity: item.quantity,
          unit_price: item.unit_price,
          gst_rate: item.gst_rate,
          cgst_amount: item.cgst_amount,
          sgst_amount: item.sgst_amount,
          igst_amount: item.igst_amount,
          line_total: item.line_total,
          product_id: item.product_id,
          sort_order: item.sort_order,
        }))
      );
    }

    console.log(`Invoice cancelled and credit note ${cnNumber} generated for booking ${bookingId}`);
  } catch (e) {
    console.error("cancelInvoiceAndIssueCreditNote failed:", (e as Error).message);
  }
}

// ─── Loyalty points clawback on cancellation ───
// Reverses all loyalty points awarded for a specific booking.
async function clawbackLoyaltyPoints(adminClient: any, bookingId: string, bookingUserId: string, cancelledBy: string) {
  try {
    // Find all point allocations linked to this booking
    const { data: pointsTxns } = await adminClient
      .from("points_transactions")
      .select("id, points, description")
      .eq("booking_id", bookingId)
      .eq("type", "allocation");

    if (!pointsTxns || pointsTxns.length === 0) {
      console.log(`No loyalty points to claw back for booking ${bookingId}`);
      return 0;
    }

    const totalToDeduct = pointsTxns.reduce((sum: number, tx: any) => sum + (tx.points || 0), 0);
    if (totalToDeduct <= 0) return 0;

    // Deduct points from user profile (use RPC, fallback to direct update)
    const { error: rpcErr } = await adminClient.rpc("increment_user_points", {
      p_user_id: bookingUserId,
      p_delta: -totalToDeduct,
    });

    if (rpcErr) {
      // Fallback: direct update, floor at 0
      const { data: profile } = await adminClient.from("profiles").select("points").eq("user_id", bookingUserId).single();
      const newPoints = Math.max(0, (profile?.points || 0) - totalToDeduct);
      await adminClient.from("profiles").update({ points: newPoints }).eq("user_id", bookingUserId);
    }

    // Log clawback transaction
    await adminClient.from("points_transactions").insert({
      user_id: bookingUserId,
      type: "redemption",
      points: totalToDeduct,
      description: `Points reversed: booking cancelled`,
      booking_id: bookingId,
      created_by: cancelledBy,
      event_type: "cancellation_clawback",
      reason: `Clawback for cancelled booking ${bookingId}`,
    });

    // Notify user
    await adminClient.from("notifications").insert({
      user_id: bookingUserId,
      title: "🔄 Points Reversed",
      message: `${totalToDeduct} EDGE points were reversed due to a booking cancellation.`,
      type: "reward",
    });

    console.log(`Clawed back ${totalToDeduct} loyalty points for booking ${bookingId}`);
    return totalToDeduct;
  } catch (e) {
    console.error("Loyalty clawback failed (non-fatal):", e);
    return 0;
  }
}

// Fetch the calendar's timezone from Google Calendar API
async function lookupCalendarTimezone(accessToken: string, calendarId: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const data = await res.json();
    if (res.ok && typeof data.timeZone === "string") {
      new Intl.DateTimeFormat("en-US", { timeZone: data.timeZone });
      return data.timeZone;
    }
  } catch (e) {
    console.error("Failed to fetch calendar timezone:", (e as Error).message);
  }
  return null;
}

async function getCalendarTimezone(accessToken: string, calendarId: string): Promise<string> {
  return (await lookupCalendarTimezone(accessToken, calendarId)) ?? "UTC";
}

function formatDate(dateStr: string, tz: string): string {
  return new Date(dateStr).toLocaleDateString("en-IN", { timeZone: tz, weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

function formatTime(dateStr: string, tz: string): string {
  return new Date(dateStr).toLocaleTimeString("en-IN", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
}

function formatTimeRange(start: string, end: string, tz: string): string {
  return `${formatTime(start, tz)} – ${formatTime(end, tz)}`;
}

function formatDateTime(dateStr: string, tz: string): string {
  return new Date(dateStr).toLocaleString("en-IN", { timeZone: tz });
}

function formatShortDate(dateStr: string, tz: string): string {
  return new Date(dateStr).toLocaleDateString("en-IN", { timeZone: tz });
}

// Build IANA-offset string for a given date in a given timezone (e.g. "+05:30")
function getUtcOffsetForTz(date: string, tz: string): string {
  const d = new Date(date);
  // Format with timezone to get offset
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(d);
  const offsetPart = parts.find(p => p.type === "timeZoneName");
  if (offsetPart) {
    // Format is like "GMT+5:30" or "GMT-8" — normalize to "+05:30"
    const match = offsetPart.value.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (match) {
      const sign = match[1];
      const hrs = match[2].padStart(2, "0");
      const mins = (match[3] || "00").padStart(2, "0");
      return `${sign}${hrs}:${mins}`;
    }
  }
  return "+00:00";
}

// ===== Calendar invite (.ics) generation =====
// Formats a JS date / ISO string into the iCal UTC timestamp form: YYYYMMDDTHHMMSSZ
function toIcsUtc(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

// Escape iCal text fields per RFC 5545 §3.3.11
function icsEscape(s: string): string {
  return String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

// Fold lines to <=75 octets per RFC 5545 §3.1
function icsFold(line: string): string {
  if (line.length <= 75) return line;
  const out: string[] = [];
  let i = 0;
  while (i < line.length) {
    out.push((i === 0 ? "" : " ") + line.slice(i, i + 73));
    i += 73;
  }
  return out.join("\r\n");
}

interface IcsParams {
  uid: string;            // stable per booking — use booking id
  sequence?: number;      // bump on reschedule
  method?: "REQUEST" | "CANCEL";
  start: string;          // ISO
  end: string;            // ISO
  summary: string;
  description?: string;
  location?: string;
}

function buildIcs(p: IcsParams): string {
  const now = toIcsUtc(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Golfer's Edge//Booking//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${p.method || "REQUEST"}`,
    "BEGIN:VEVENT",
    `UID:${p.uid}`,
    `SEQUENCE:${p.sequence ?? 0}`,
    `DTSTAMP:${now}`,
    `DTSTART:${toIcsUtc(p.start)}`,
    `DTEND:${toIcsUtc(p.end)}`,
    `SUMMARY:${icsEscape(p.summary)}`,
    p.description ? `DESCRIPTION:${icsEscape(p.description)}` : "",
    p.location ? `LOCATION:${icsEscape(p.location)}` : "",
    "STATUS:CONFIRMED",
    "TRANSP:OPAQUE",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

// Uploads the .ics to the booking-ics bucket and returns a long-lived signed URL.
// Returns null on any failure — caller should treat the email as still sendable.
async function generateAddToCalendarUrl(
  client: ReturnType<typeof createAdminClient>,
  bookingId: string,
  params: Omit<IcsParams, "uid">,
): Promise<string | null> {
  try {
    const ics = buildIcs({ uid: `booking-${bookingId}@golfersedge`, ...params });
    const path = `${bookingId}.ics`;
    const { error: upErr } = await client.storage
      .from("booking-ics")
      .upload(path, new Blob([ics], { type: "text/calendar" }), {
        contentType: "text/calendar; charset=utf-8",
        upsert: true,
      });
    if (upErr) {
      console.error("ICS upload failed:", upErr.message);
      return null;
    }
    // Link works until a day after the session; cancellation deletes the file.
    const { data, error: signErr } = await client.storage
      .from("booking-ics")
      .createSignedUrl(path, icsLinkLifetimeSeconds(params.end));
    if (signErr || !data?.signedUrl) {
      console.error("ICS sign failed:", signErr?.message);
      return null;
    }
    return data.signedUrl;
  } catch (e) {
    console.error("generateAddToCalendarUrl error:", (e as Error).message);
    return null;
  }
}

// Generates a CANCEL .ics with same UID + bumped SEQUENCE.
// When the user opens it, calendar apps recognize the matching UID and
// auto-remove (or mark cancelled) the original event.
async function generateCancelCalendarUrl(
  client: ReturnType<typeof createAdminClient>,
  bookingId: string,
  params: { start: string; end: string; summary: string; location?: string },
): Promise<string | null> {
  try {
    const ics = buildIcs({
      uid: `booking-${bookingId}@golfersedge`,
      sequence: 1,
      method: "CANCEL",
      start: params.start,
      end: params.end,
      summary: params.summary,
      location: params.location,
    });
    const path = `${bookingId}-cancel.ics`;
    const { error: upErr } = await client.storage
      .from("booking-ics")
      .upload(path, new Blob([ics], { type: "text/calendar" }), {
        contentType: "text/calendar; charset=utf-8; method=CANCEL",
        upsert: true,
      });
    // The booking is cancelled: remove the original invite so any previously
    // emailed "Add to calendar" link stops working.
    const { error: rmErr } = await client.storage.from("booking-ics").remove([`${bookingId}.ics`]);
    if (rmErr) console.error("Original ICS removal failed:", rmErr.message);
    if (upErr) {
      console.error("Cancel ICS upload failed:", upErr.message);
      return null;
    }
    const { data, error: signErr } = await client.storage
      .from("booking-ics")
      .createSignedUrl(path, icsLinkLifetimeSeconds(params.end, new Date(), 30));
    if (signErr || !data?.signedUrl) {
      console.error("Cancel ICS sign failed:", signErr?.message);
      return null;
    }
    return data.signedUrl;
  } catch (e) {
    console.error("generateCancelCalendarUrl error:", (e as Error).message);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Body size limit: 256 KB is generous for any calendar-sync operation
    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > 256_000) {
      return new Response(JSON.stringify({ error: "Request body too large" }), {
        status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action, ...params } = body;

    // Read only the signed-in member's history; calendar identifiers never leave the server.
    if (action === "my_bookings") {
      const reply = (payload: object) => new Response(JSON.stringify(payload), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
      try {
        const authHeader = req.headers.get("Authorization");
        if (!authHeader?.startsWith("Bearer ")) return reply({ error: "Unauthorized" });
        const memberClient = createClient(
          Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
          { global: { headers: { Authorization: authHeader } } },
        );
        const { data: { user }, error: authError } = await memberClient.auth.getUser();
        if (authError || !user) return reply({ error: "Unauthorized" });
        const { data: bookings, error } = await memberClient.from("bookings")
          .select("*").eq("user_id", user.id).order("start_time", { ascending: false });
        if (error) return reply({ error: "Unable to load booking history" });
        if (!bookings?.length) return reply({ bookings: [] });
        const adminClient = createAdminClient();
        // A calendar outage must not hide bookings or imply a guessed local timezone.
        let accessToken: string | null = null;
        try {
          const key = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY");
          if (key) accessToken = await getAccessToken(JSON.parse(key));
        } catch {
          console.error("Booking history calendar timezone lookup unavailable");
        }
        const enriched = await enrichBookingTimezones(bookings, async (bayId, city) => {
          const { data: bay } = bayId
            ? await adminClient.from("bays").select("name").eq("id", bayId).maybeSingle()
            : { data: null };
          const calendar = await resolveCalendarEmail(adminClient, { bay_id: bayId, city });
          return { name: bay?.name ?? null, calendar };
        }, (calendar) => accessToken ? lookupCalendarTimezone(accessToken, calendar) : Promise.resolve(null));
        return reply({ bookings: enriched });
      } catch {
        return reply({ error: "Unable to load booking history" });
      }
    }

    // Guest booking does not require authentication
    if (action === "guest_booking") {
      let authenticatedStaffId: string | null = null;
      // Only the payment webhook/reconciler (service credential) or signed-in
      // staff recording walk-ins may create these bookings and revenue rows.
      if (!isServiceRoleToken(req.headers.get("Authorization"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))) {
        const staffClient = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
        const { data: { user: staffUser } } = await staffClient.auth.getUser();
        const { data: isStaff } = staffUser && !staffUser.is_anonymous
          ? await createAdminClient().rpc("is_admin_or_site_admin", { _user_id: staffUser.id })
          : { data: false };
        if (!isStaff) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        authenticatedStaffId = staffUser?.id ?? null;
      }
      if (params.credit_amount != null && Number(params.credit_amount) > 0) {
        try {
          const admin = createAdminClient();
          const result = await createStaffCreditBooking(admin, authenticatedStaffId, params);
          const booking = result.booking;
          if (!result.already_finalized && booking.status !== "completed") {
            try {
              const mode = await cityBookingMode(admin, booking.city);
              let timeZone = mode.timezone;
              const calendar = await resolveCalendarEmail(admin, { bay_id: booking.bay_id, city: booking.city });
              const sak = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY");
              if (calendar && sak && !booking.parent_booking_id) {
                const token = await getAccessToken(JSON.parse(sak));
                timeZone = await getCalendarTimezone(token, calendar);
                const event = await createEvent(token, calendar, `${params.bay_name || booking.city} - ${params.guest_name || "Member"}`, booking.start_time, booking.end_time, timeZone, headcountDescription(`Guest booking by ${params.guest_name || "Member"}\nEmail: ${params.guest_email || ""}\nPhone: ${params.guest_phone || ""}\nAmount paid: ${params.currency} ${Number(params.amount).toFixed(2)}`, booking));
                await admin.from("bookings").update({ calendar_event_id: event.id }).eq("id", booking.id);
              }
              if (booking.parent_booking_id) {
                const token = sak ? await getAccessToken(JSON.parse(sak)) : null;
                if (token) await refreshBookingHeadcount(admin, token, booking.parent_booking_id);
              }
              await sendBookingConfirmedNotifications(admin, { bookingId: booking.id, userId: booking.user_id, city: booking.city, bayLabel: params.bay_name || booking.city, isCoaching: booking.session_type === "coaching", dateLabel: formatDate(booking.start_time, timeZone), timeLabel: formatTimeRange(booking.start_time, booking.end_time, timeZone), dateTimeLabel: formatDateTime(booking.start_time, timeZone), duration: `${booking.duration_minutes / 60}h`, hoursRemaining: "N/A (paid using credit)", memberNameFallback: params.guest_name || "A member", paymentMethod: params.gateway_name }, bookingNotifyHelpers);
            } catch (error) { console.error("Staff credit booking confirmed; calendar/notification follow-up failed:", (error as Error).message); }
          }
          return new Response(JSON.stringify(result), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch (error) { return new Response(JSON.stringify({ error: (error as Error).message }), { headers: { ...corsHeaders, "Content-Type": "application/json" } }); }
      }
      // bay_id / bay_name may be reassigned when an app-calendar city moves a paid
      // booking to another free bay of the same type.
      // deno-lint-ignore prefer-const
      let {
        payment_id, order_id,
        start_time, end_time, duration_minutes, city, bay_id, bay_name,
        session_type, guest_name, guest_email, guest_phone, num_players,
        user_id_override,
        billing_status, // 'deferred' for corporate monthly customers
        backdated, // true for corporate accounting entries in the past
        parent_booking_id, // set when adding a participant to an existing booking
      } = params;
      const numPlayers = validateHeadcount(num_players, session_type);
      // Never trust a caller-chosen calendar: always use the bay's configured one.
      let calendar_email: string | null = null;
      const isDeferred = billing_status === "deferred";
      // Treat any start_time strictly before "now" as backdated — covers both
      // prior-date entries and same-day past-slot walk-ins. Skips Google Calendar
      // event creation, admin notifications and the guest confirmation email.
      const isBackdated = backdated === true || new Date(start_time).getTime() < Date.now();
      const isParticipant = !!parent_booking_id;


      const adminClient = createAdminClient();
      const selectedCorporateAccount = params.corporate_account_id ?? null;
      if (isDeferred || selectedCorporateAccount || params.gateway_name === "corporate_deferred") {
        if (!isDeferred || !selectedCorporateAccount || !user_id_override) {
          return new Response(JSON.stringify({ error: "Select a corporate member and billing account" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const authHeader = req.headers.get("Authorization");
        const authClient = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", { global: { headers: { Authorization: authHeader ?? "" } } });
        const { data: { user }, error: authError } = await authClient.auth.getUser();
        if (authError || !user || user.is_anonymous) {
          return new Response(JSON.stringify({ error: "Administrator sign-in required" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const { error: corporateError } = await adminClient.rpc("validate_corporate_booking", {
          _caller: user.id, _profile_ref: user_id_override, _account_id: selectedCorporateAccount, _city: city,
        });
        if (corporateError) return new Response(JSON.stringify({ error: corporateError.message }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const { data: bay, error: bayError } = await adminClient.from("bays").select("city").eq("id", bay_id).maybeSingle();
        if (bayError || !bay || bay.city !== city) return new Response(JSON.stringify({ error: "Select a bay in this city" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Resolve the calendar mailbox server-side from the bay; callers cannot choose it.
      calendar_email = await resolveCalendarEmail(adminClient, { bay_id, city });

      // Atomic de-duplication: the browser handler AND the razorpay webhook can
      // both invoke this endpoint concurrently for the same payment. A read-then-
      // write guard (SELECT revenue_transactions → INSERT booking) is racy — both
      // callers can pass the read and create duplicate bookings + calendar events.
      //
      // Instead, atomically claim the pending_guest_bookings row by transitioning
      // status into 'processing' via SECURITY DEFINER RPC. Only ONE caller wins
      // the CAS; the loser sees a non-recoverable status and bails out, returning
      // the booking already created by the winner.
      if (order_id) {
        const { data: claimRows, error: claimErr } = await adminClient
          .rpc("try_claim_pending_guest_booking", { _order_id: order_id });
        if (claimErr) {
          console.error(`[calendar-sync v3] try_claim_pending_guest_booking failed order=${order_id}: ${claimErr.message}`);
          return new Response(
            JSON.stringify({ error: "claim failed", detail: claimErr.message }),
            { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        const claimRow: any = Array.isArray(claimRows) ? claimRows[0] : claimRows;
        if (!claimRow || claimRow.claimed !== true) {
          console.log(`[calendar-sync v3] claim_lost order=${order_id} status=${claimRow?.current_status} existing_booking=${claimRow?.existing_booking_id}`);
          return new Response(
            JSON.stringify({
              status: "already_finalized",
              booking_id: claimRow?.existing_booking_id ?? null,
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        console.log(`[calendar-sync v3] claim_won order=${order_id}`);
      }



      // Check for overlapping bookings (skip for backdated accounting entries
      // and for participant add-ons that ride on an existing booking's slot).
      // App-calendar cities reserve a free bay from app records: a paid checkout
      // may move to another bay of the same type; staff walk-ins keep their bay.
      const guestMode = await cityBookingMode(adminClient, city);
      let guestInsertHoldId: string | null = null;
      if (guestMode.source === "app" && !isBackdated && !isParticipant) {
        const requested = await loadBay(adminClient, bay_id);
        const paymentHoldId = await holdForOrder(adminClient, order_id);
        const reservation = requested
          ? await reserveBay(adminClient, {
              bay: requested, exact: !order_id, start: start_time, end: end_time,
              holdMinutes: INSERT_HOLD_MINUTES, replaceHoldId: paymentHoldId,
            })
          : null;
        if (!reservation) {
          if (order_id) {
            const refund = await refundCheckoutPayment(adminClient, {
              city, gateway: params.gateway_name, orderId: order_id, paymentId: payment_id, amount: Number(params.amount) || 0,
              notes: { reason: "slot_unavailable", order_id },
            });
            await adminClient.from("pending_guest_bookings")
              .update({ status: refund.ok ? "refunded" : "failed", error_message: refund.ok ? "Slot taken before payment finished; refunded" : `Slot unavailable; ${refund.error}` })
              .eq("razorpay_order_id", order_id);
            console.warn(`[calendar-sync] guest slot unavailable order=${order_id} refunded=${refund.ok}`);
          }
          return new Response(
            JSON.stringify({ error: "This slot is no longer available. Please refresh and try again.", refunded: !!order_id }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        guestInsertHoldId = reservation.hold_id;
        if (reservation.bay_id !== bay_id) {
          bay_id = reservation.bay_id;
          bay_name = (await loadBay(adminClient, bay_id))?.name ?? bay_name;
        }
        calendar_email = await resolveCalendarEmail(adminClient, { bay_id, city });
      } else if (!isBackdated && !isParticipant) {
        const overlapQuery = adminClient
          .from("bookings")
          .select("id")
          .in("status", ["confirmed", "pending"])
          .gt("end_time", start_time)
          .lt("start_time", end_time);
        if (bay_id) overlapQuery.eq("bay_id", bay_id);
        else overlapQuery.eq("city", city);

        const { data: existing } = await overlapQuery;
        if (existing && existing.length > 0) {
          return new Response(
            JSON.stringify({ error: "This slot is no longer available. Please refresh and try again." }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }


      const bracketTag = await resolveCorporateTag(adminClient, selectedCorporateAccount, "Guest");

      // Calendar event creation is deferred until AFTER the booking row is
      // inserted. Creating the event first risks orphan calendar entries if
      // the booking insert fails or loses a unique-constraint race.
      let calendarEventId: string | null = null;
      const serviceAccountKeyStr = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY");


      // If user_id_override is provided (admin booking for existing member), use it directly
      let guestUserId = "00000000-0000-0000-0000-000000000000";
      if (user_id_override) {
        guestUserId = user_id_override;
      } else if (guest_email || guest_phone) {
        // Dedup priority: email first, then phone. When both are present we
        // cross-patch the missing identifier so we don't fragment the Guest list
        // when the same person is entered with email-only one day and phone-only
        // the next.
        const normEmail = guest_email ? String(guest_email).trim().toLowerCase() : null;
        // Strip everything except digits, then keep last 10 digits as the canonical
        // lookup key. Stored values vary: "9611666786", "+91 9611666786", "+919611666786".
        const phoneDigits = guest_phone ? String(guest_phone).replace(/\D/g, "") : "";
        const normPhoneLast10 = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : phoneDigits;

        let existingProfile: any = null;
        if (normEmail) {
          const { data } = await adminClient
            .from("profiles")
            .select("id, user_id, display_name, email, phone, preferred_city")
            .ilike("email", normEmail)
            .maybeSingle();
          existingProfile = data;
        }
        if (!existingProfile && normPhoneLast10) {
          // Match any stored phone whose digits end with the same last-10.
          const { data } = await adminClient
            .from("profiles")
            .select("id, user_id, display_name, email, phone, preferred_city")
            .ilike("phone", `%${normPhoneLast10}`)
            .limit(1)
            .maybeSingle();
          existingProfile = data;
        }

        if (existingProfile) {
          const ep: any = existingProfile;
          guestUserId = ep.user_id || ep.id;
          // Cross-patch: fill in whichever identifier is currently missing on the
          // profile, and keep display_name / preferred_city populated.
          await adminClient
            .from("profiles")
            .update({
              email: ep.email || normEmail || null,
              phone: ep.phone || guest_phone || null,
              preferred_city: ep.preferred_city || city || null,
              display_name: ep.display_name || guest_name,
            })
            .eq("id", ep.id);
        } else {
          const { data: newProfile } = await adminClient
            .from("profiles")
            .insert({
              display_name: guest_name,
              email: normEmail,
              phone: guest_phone || null,
              user_type: "guest",
              preferred_city: city || null,
            })
            .select("id, user_id")
            .single();
          if (newProfile) {
            const np: any = newProfile;
            guestUserId = np.user_id || np.id;
          }
        }
      }

      // Insert booking
      const noteParts = [`Guest: ${guest_name} | ${guest_email} | ${guest_phone}`];
      if (isBackdated) noteParts.push("[Backdated accounting entry]");
      if (isParticipant) noteParts.push("[Participant add-on]");
      const { data: booking, error: bookingError } = await adminClient
        .from("bookings")
        .insert({
          user_id: guestUserId,
          city,
          start_time,
          end_time,
          duration_minutes,
          status: isBackdated ? "completed" : "confirmed",
          session_type: session_type || "practice",
          num_players: numPlayers,
          bay_id: bay_id || null,
          calendar_event_id: calendarEventId,
          note: noteParts.join(" "),
          billing_status: isDeferred ? "deferred" : "immediate",
          corporate_account_id: selectedCorporateAccount,
          parent_booking_id: parent_booking_id || null,
        })
        .select()
        .single();
      await releaseHold(adminClient, guestInsertHoldId);


      if (bookingError) {
        const isOverlap = (bookingError as any).code === "23P01";
        if (isOverlap) {
          // DB-level safety net (bookings_no_overlap_per_bay) caught a slot collision —
          // another concurrent caller created the booking first. Return their booking.
          console.warn(`[calendar-sync v3] db_overlap_blocked order=${order_id} bay=${bay_id} start=${start_time}`);
          if (order_id) {
            const { data: existingTx } = await adminClient
              .from("revenue_transactions")
              .select("booking_id")
              .eq("gateway_order_ref", order_id)
              .eq("transaction_type", "guest_booking")
              .maybeSingle();
            return new Response(
              JSON.stringify({ status: "already_finalized", booking_id: existingTx?.booking_id ?? null }),
              { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
          return new Response(
            JSON.stringify({ error: "This slot is no longer available. Please refresh and try again." }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        // Release the claim so the webhook/cron can retry.
        if (order_id) {
          await adminClient.rpc("release_pending_guest_booking", {
            _order_id: order_id,
            _error: `booking insert failed: ${bookingError.message}`,
          });
        }
        throw bookingError;
      }


      // Create revenue transaction for guest booking — SKIP for deferred (corporate) bookings.
      // A duplicate gateway_order_ref means another finalizer already wrote revenue for
      // this order (the unique partial index on revenue_transactions enforces this).
      // That is a hard signal we lost the race AFTER claiming, so we must roll back
      // the booking we just inserted to avoid leaving a duplicate booking row.
      if (!isDeferred) {
        const revUserId = guestUserId && guestUserId !== "00000000-0000-0000-0000-000000000000"
          ? guestUserId
          : null;
        const { error: revErr } = await adminClient.from("revenue_transactions").insert({
          transaction_type: "guest_booking",
          amount: params.amount || 0,
          currency: params.currency || "INR",
          user_id: revUserId,
          guest_name,
          guest_email,
          guest_phone,
          gateway_name: params.gateway_name || "razorpay",
          gateway_order_ref: order_id || null,
          gateway_payment_ref: payment_id || null,
          booking_id: booking.id,
          description: `Guest booking - ${bay_name || city} - ${guest_name}`,
          status: "confirmed",
          city: city || null,
        });
        if (revErr) {
          const isDup = (revErr as any).code === "23505";
          console.error(`Revenue insert failed (dup=${isDup}): ${revErr.message}`);
          // Roll back the duplicate booking we just created.
          await adminClient.from("bookings").delete().eq("id", booking.id);
          if (isDup && order_id) {
            const { data: existingTx } = await adminClient
              .from("revenue_transactions")
              .select("booking_id")
              .eq("gateway_order_ref", order_id)
              .eq("transaction_type", "guest_booking")
              .maybeSingle();
            return new Response(
              JSON.stringify({ status: "already_finalized", booking_id: existingTx?.booking_id ?? null }),
              { headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
          if (order_id) {
            await adminClient.rpc("release_pending_guest_booking", {
              _order_id: order_id,
              _error: `revenue insert failed: ${revErr.message}`,
            });
          }
          throw revErr;
        }
      }

      // Create Google Calendar event AFTER booking + revenue are committed.
      // Skip for backdated entries and participant add-ons (parent already has the event).
      if (!isBackdated && !isParticipant && serviceAccountKeyStr && calendar_email) {
        try {
          const serviceAccountKey = JSON.parse(serviceAccountKeyStr);
          const accessToken = await getAccessToken(serviceAccountKey);
          const calTz = await getCalendarTimezone(accessToken, calendar_email);
          const summary = `${bay_name || city} - ${guest_name} (${bracketTag})`;
          const amtPaid = params.amount != null ? `${params.currency || "INR"} ${Number(params.amount).toFixed(2)}` : "N/A";
          const desc = headcountDescription(`Guest booking by ${guest_name}\nEmail: ${guest_email}\nPhone: ${guest_phone}\nAmount paid: ${amtPaid}`, booking);
          const calEvent = await createEvent(accessToken, calendar_email, summary, start_time, end_time, calTz, desc);
          calendarEventId = calEvent.id;
          await adminClient.from("bookings").update({ calendar_event_id: calendarEventId }).eq("id", booking.id);
          (booking as any).calendar_event_id = calendarEventId;
        } catch (e) {
          console.error("Calendar event creation failed (non-fatal for guest):", e);
        }
      }


      // Get timezone once for notifications (reuse cached access token if available)
      let headcountWarning: string | null = null;
      if (isParticipant && serviceAccountKeyStr) {
        try { headcountWarning = await refreshParentHeadcount(adminClient, await getAccessToken(JSON.parse(serviceAccountKeyStr)), parent_booking_id); }
        catch (error) { console.error("Parent headcount token failed:", (error as Error).message); headcountWarning = "Booking saved, but the parent calendar headcount needs a retry."; }
      }
      let calTzNotify = "UTC";
      try {
        if (calendar_email && serviceAccountKeyStr) {
          const sak = JSON.parse(serviceAccountKeyStr);
          const notifyToken = await getAccessToken(sak);
          calTzNotify = await getCalendarTimezone(notifyToken, calendar_email);
        }
      } catch (e) {
        console.error("Failed to get calendar timezone for notifications:", (e as Error).message);
      }

      // Notify admins + site-admins about the guest booking (skip for backdated entries)
      if (!isBackdated) {
        try {
          const notifyAdminIds = await getAdminAndSiteAdminIds(adminClient, city);
          await notifyAdminsInApp(adminClient, notifyAdminIds, "📅 New Guest Booking", `Guest ${guest_name} booked ${bay_name || city} on ${formatDateTime(start_time, calTzNotify)}.`);
          await notifyAdmins(adminClient, notifyAdminIds, "admin_new_booking", `📅 New Guest Booking — ${city}`, {
            member_name: guest_name,
            city,
            bay: bay_name || city,
            date: formatDate(start_time, calTzNotify),
            time: formatTimeRange(start_time, end_time, calTzNotify),
            duration: `${duration_minutes} min`,
            session_type: "practice",
            is_guest: true,
          });
        } catch (e) {
          console.error("Failed to notify admins about guest booking:", (e as Error).message);
        }
      }

      // Send confirmation email to the guest (skip for backdated entries)
      if (!isBackdated && guest_email) {
        const addToCalendarUrl = await generateAddToCalendarUrl(adminClient, booking.id, {
          start: start_time,
          end: end_time,
          summary: `Bay Booking — ${bay_name || city}`,
          description: `Your booking at ${bay_name || city} is confirmed.`,
          location: `${bay_name || city}, ${city}`,
        });
        try {
          await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-notification-email`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            },
            body: JSON.stringify({
              template: "guest_booking_confirmed",
              subject: "✅ Your Booking is Confirmed!",
              recipient_email: guest_email,
              data: {
                display_name: guest_name,
                city,
                bay: bay_name || city,
                date: formatDate(start_time, calTzNotify),
                time: formatTimeRange(start_time, end_time, calTzNotify),
                duration: `${duration_minutes} min`,
                amount: params.amount || null,
                currency: params.currency || "INR",
                coupon_code: params.coupon_code || null,
                discount_amount: params.discount_amount || 0,
                original_amount: params.original_amount || null,
                add_to_calendar_url: addToCalendarUrl,
              },
            }),
          });
        } catch (e) {
          console.error("Failed to send guest confirmation email:", (e as Error).message);
        }
      }

      // Mark pending_guest_bookings row as completed (if exists)
      if (order_id) {
        try {
          await adminClient
            .from("pending_guest_bookings")
            .update({ status: "completed", finalized_at: new Date().toISOString() })
            .eq("razorpay_order_id", order_id);
        } catch (e) {
          console.error("Failed to mark pending_guest_bookings completed:", (e as Error).message);
        }
      }

      return new Response(JSON.stringify({ booking, calendar_warning: headcountWarning }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Finalize a signed-in member booking from a pending_bookings row.
    // Called by razorpay-webhook and reconcile-pending-payments (service role).
    // Fully idempotent via a status CAS: only the first caller that flips
    // 'pending' → 'processing' actually creates the booking.
    if (action === "finalize_pending_member_booking") {
      if (!isServiceRoleToken(req.headers.get("Authorization"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const { razorpay_order_id, payment_id } = params as {
        razorpay_order_id?: string;
        payment_id?: string | null;
      };
      if (!razorpay_order_id) {
        return new Response(
          JSON.stringify({ error: "razorpay_order_id required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const adminClient = createAdminClient();

      // Atomic claim: only rows currently 'pending' or webhook_error/failed can be picked up.
      const creditSettlement = await settleCreditCheckout(adminClient, razorpay_order_id, payment_id ?? null);
      if (creditSettlement?.unavailable) return new Response(JSON.stringify({ error: "This booking could not be confirmed. Your unused credit is available again; check refund requests for any online payment.", refunded: creditSettlement.refunded }), { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (creditSettlement?.alreadyFinalized) return new Response(JSON.stringify({ booking: creditSettlement.booking, already_finalized: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const { data: claimed, error: claimErr } = await adminClient
        .from("pending_bookings")
        .update({ status: "processing" })
        .eq("razorpay_order_id", razorpay_order_id)
        .in("status", ["pending", "webhook_error", "failed", "error", "signature_failed"])
        .select("*")
        .maybeSingle();

      if (claimErr) {
        console.error(`[calendar-sync] finalize_pending_member_booking claim failed: ${claimErr.message}`);
        return new Response(
          JSON.stringify({ error: "claim failed", detail: claimErr.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (!claimed && !creditSettlement) {
        // Already completed / processing by another caller. Return existing booking id if any.
        const { data: existing } = await adminClient
          .from("pending_bookings")
          .select("status, booking_id")
          .eq("razorpay_order_id", razorpay_order_id)
          .maybeSingle();
        return new Response(
          JSON.stringify({ status: "already_finalized", booking_id: existing?.booking_id ?? null }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const row = creditSettlement?.row ?? claimed;
      if (!row) throw new Error("Pending booking not found");

      const release = async (errMsg: string, finalStatus = "webhook_error") => {
        if (creditSettlement) return; // Credit booking and invoice already committed together.
        await adminClient
          .from("pending_bookings")
          .update({ status: finalStatus, error_message: errMsg })
          .eq("id", row.id);
      };

      try {
        const memberMode = await cityBookingMode(adminClient, row.city);
        let booking = creditSettlement?.booking;
        let memberInsertHoldId: string | null = null;
        if (!creditSettlement && memberMode.source === "app") {
          // Turn the payment hold into a booking; if the hold ran out and the bay was
          // taken, use another free bay of the same type, otherwise refund.
          const requested = await loadBay(adminClient, row.bay_id);
          const reservation = requested
            ? await reserveBay(adminClient, {
                bay: requested, exact: false, start: row.start_time, end: row.end_time,
                holdMinutes: INSERT_HOLD_MINUTES, replaceHoldId: await holdForOrder(adminClient, row.razorpay_order_id),
              })
            : null;
          if (!reservation) {
            const refund = await refundCheckoutPayment(adminClient, {
              city: row.city, gateway: row.payment_gateway, orderId: row.razorpay_order_id, paymentId: payment_id, amount: Number(row.amount) || 0,
              notes: { reason: "slot_unavailable", order_id: row.razorpay_order_id },
            });
            await release(refund.ok ? "Slot taken before payment finished; refunded" : `Slot unavailable; ${refund.error}`, refund.ok ? "refunded" : "failed");
            return new Response(
              JSON.stringify({ error: "slot no longer available", refunded: refund.ok }),
              { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
          memberInsertHoldId = reservation.hold_id;
          if (reservation.bay_id !== row.bay_id) {
            row.bay_id = reservation.bay_id;
            row.bay_name = (await loadBay(adminClient, reservation.bay_id))?.name ?? row.bay_name;
          }
        } else if (!creditSettlement) {
          // Overlap check
          const overlapQuery = adminClient
            .from("bookings")
            .select("id")
            .in("status", ["confirmed", "pending"])
            .gt("end_time", row.start_time)
            .lt("start_time", row.end_time);
          if (row.bay_id) overlapQuery.eq("bay_id", row.bay_id);
          else overlapQuery.eq("city", row.city);
          const { data: existingBookings } = await overlapQuery;
          if (existingBookings && existingBookings.length > 0) {
            await release("slot no longer available", "failed");
            return new Response(
              JSON.stringify({ error: "slot no longer available" }),
              { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
        }

        const bayLabel = row.bay_name || row.city;
        const isCoaching = row.session_type === "coaching";

        if (!creditSettlement) {
        const { data: insertedBooking, error: bookingError } = await adminClient
          .from("bookings")
          .insert({
            user_id: row.user_id,
            city: row.city,
            start_time: row.start_time,
            end_time: row.end_time,
            duration_minutes: row.duration_minutes,
            status: "confirmed",
            session_type: row.session_type || "practice",
            num_players: validateHeadcount(row.num_players, row.session_type),
            bay_id: row.bay_id || null,
            calendar_event_id: null,
            note: "[Auto-finalized by payment webhook]",
          })
          .select()
          .single();
        booking = insertedBooking;
        await releaseHold(adminClient, memberInsertHoldId);

        if (bookingError) {
          if ((bookingError as any).code === "23P01") {
            await release("db overlap", "failed");
            return new Response(
              JSON.stringify({ error: "slot no longer available" }),
              { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
          await release(`booking insert failed: ${bookingError.message}`);
          throw bookingError;
        }

        // Revenue transaction
        try {
          await adminClient.from("revenue_transactions").insert({
            transaction_type: "payment",
            amount: row.amount || 0,
            currency: row.currency || "INR",
            user_id: row.user_id,
            gateway_name: row.payment_gateway || "razorpay",
            gateway_order_ref: row.razorpay_order_id,
            gateway_payment_ref: payment_id || "webhook_reconciled",
            booking_id: booking.id,
            description: `Payment - ${bayLabel} - ${row.display_name || "Member"}`,
            status: "confirmed",
            city: row.city,
          });
        } catch (e) {
          console.error("[calendar-sync] finalize_pending_member_booking revenue insert failed:", (e as Error).message);
        }
        }
        if (!booking) throw new Error("Booking commit did not return a booking");

        // Google Calendar event (best-effort)
        let notifyTz = "Asia/Kolkata";
        try {
          const sakStr = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY");
          const calendar_email = await resolveCalendarEmail(adminClient, { bay_id: row.bay_id, city: row.city });
          if (sakStr && calendar_email) {
            const sak = JSON.parse(sakStr);
            const accessToken = await getAccessToken(sak);
            const calTz = await getCalendarTimezone(accessToken, calendar_email);
            notifyTz = calTz || notifyTz;
            const summary = `${bayLabel} - ${row.display_name || "Member"}${isCoaching ? " (Coaching)" : ""}`;
            const desc = headcountDescription(`Booked by ${row.display_name || "Member"} via Golfer's Edge${isCoaching ? " - Coaching Session" : ""}`, booking);
            const calEvent = await createEvent(accessToken, calendar_email, summary, row.start_time, row.end_time, calTz, desc);
            await adminClient.from("bookings").update({ calendar_event_id: calEvent.id }).eq("id", booking.id);
          }
        } catch (e) {
          console.error("[calendar-sync] finalize_pending_member_booking calendar event failed:", (e as Error).message);
        }

        // Notify member
        try {
          await adminClient.from("notifications").insert({
            user_id: row.user_id,
            title: "Bay Booked!",
            message: `Your ${bayLabel} booking has been confirmed.`,
            type: "booking",
          });
        } catch (_) {}

        // Member confirmation email + admin alerts — identical to the browser
        // flow. Best-effort: the booking is already confirmed either way.
        const addToCalendarUrlRecovered = await generateAddToCalendarUrl(adminClient, booking.id, {
          start: row.start_time,
          end: row.end_time,
          summary: `${isCoaching ? "Coaching" : "Bay"} Booking — ${bayLabel}`,
          description: `Your ${isCoaching ? "coaching session" : "bay booking"} at ${bayLabel} is confirmed.`,
          location: `${bayLabel}, ${row.city}`,
        });
        await sendBookingConfirmedNotifications(
          adminClient,
          {
            bookingId: booking.id,
            userId: row.user_id,
            city: row.city,
            bayLabel,
            isCoaching,
            dateLabel: formatDate(row.start_time, notifyTz),
            timeLabel: formatTimeRange(row.start_time, row.end_time, notifyTz),
            dateTimeLabel: formatDateTime(row.start_time, notifyTz),
            duration: `${((row.duration_minutes ?? 60) / 60).toFixed(1).replace(/\.0$/, "")}h`,
            hoursRemaining: creditSettlement ? "N/A (paid using credit)" : "N/A (paid via gateway)",
            addToCalendarUrl: addToCalendarUrlRecovered,
            memberNameFallback: row.display_name || "A member",
            paymentMethod: row.payment_gateway || "razorpay",
          },
          bookingNotifyHelpers,
        );


        // Mark completed
        await adminClient
          .from("pending_bookings")
          .update({
            status: "completed",
            booking_id: booking.id,
            finalized_at: new Date().toISOString(),
            error_message: null,
          })
          .eq("id", row.id);

        return new Response(
          JSON.stringify({ booking }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      } catch (e) {
        if (creditSettlement?.booking) {
          console.error("Credit booking confirmed; follow-up notification failed:", (e as Error).message);
          return new Response(JSON.stringify({ booking: creditSettlement.booking, notification_warning: "Booking confirmed; notification could not be completed" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        await release(`unexpected error: ${(e as Error).message}`);
        throw e;
      }
    }


    // Corrections commit independently of the optional Google mirror.
    if (action === "correct_booking_date") {
      const reply = (data: object) => new Response(JSON.stringify(data), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const parsed = z.object({ booking_id: z.string().uuid(), start_time: z.string().datetime({ offset: true }), expected_start: z.string().datetime({ offset: true }), expected_end: z.string().datetime({ offset: true }), reason: z.string().trim().min(1).max(500) }).safeParse(params);
      if (!parsed.success) return reply({ error: "Check the booking, date, time and correction reason" });
      const authorization = req.headers.get("Authorization");
      if (!authorization?.startsWith("Bearer ")) return reply({ error: "Sign in as staff to correct a booking" });
      const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
      const { data: { user }, error: authError } = await caller.auth.getUser();
      if (authError || !user) return reply({ error: "Sign in as staff to correct a booking" });
      const input = parsed.data;
      const admin = createAdminClient();
      const { data: booking, error: lookupError } = await admin.from("bookings").select("*").eq("id", input.booking_id).maybeSingle();
      const { data: staff } = await caller.rpc("is_admin_or_site_admin", { _user_id: user.id });
      if (!staff) return reply({ error: "Staff access required" });
      if (lookupError || !booking) return reply({ error: "Booking not found" });
      const { data: allowed } = await caller.rpc("has_city_access", { _user_id: user.id, _city: booking.city });
      if (!allowed) return reply({ error: "This booking is outside your assigned location" });
      const mode = await cityBookingMode(admin, booking.city);
      const calendar = await resolveCalendarEmail(admin, { bay_id: booking.bay_id, city: booking.city });
      const key = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY");
      let token: string | null = null;
      const newEnd = new Date(new Date(input.start_time).getTime() + new Date(booking.end_time).getTime() - new Date(booking.start_time).getTime()).toISOString();
      if (mode.source === "google") {
        try {
          if (!key || !calendar) throw new Error("Calendar unavailable");
          token = await getAccessToken(JSON.parse(key));
          const events = await listEvents(token, calendar, input.start_time, newEnd);
          if (events.some((e: { id: string; status?: string; start: { dateTime?: string; date?: string }; end: { dateTime?: string; date?: string } }) => e.id !== booking.calendar_event_id && e.status !== "cancelled" && new Date(e.start.dateTime || e.start.date!).getTime() < new Date(newEnd).getTime() && new Date(e.end.dateTime || e.end.date!).getTime() > new Date(input.start_time).getTime())) return reply({ error: "Google Calendar has another booking or block at this time" });
        } catch { return reply({ error: "Could not check Google Calendar availability. No dates were changed; please retry." }); }
      }
      const { data: result, error } = await admin.rpc("correct_booking_date", { p_actor: user.id, p_booking: input.booking_id, p_start: input.start_time, p_expected_start: input.expected_start, p_expected_end: input.expected_end, p_reason: input.reason });
      if (error) return reply({ error: error.message });
      let calendarWarning: string | undefined;
      try {
        if (!key || !calendar) throw new Error("Calendar unavailable");
        token ||= await getAccessToken(JSON.parse(key));
        if (booking.calendar_event_id) {
          await patchEventTimes(token, calendar, booking.calendar_event_id, input.start_time, newEnd, mode.timezone);
        } else {
          const bay = await loadBay(admin, booking.bay_id);
          const who = await resolveProfileDisplayName(admin, booking.user_id, "Booking");
          const event = await createEvent(token, calendar, `${bay?.name || booking.city} - ${who}`, input.start_time, newEnd, mode.timezone);
          const { error: saveError } = await admin.from("bookings").update({ calendar_event_id: event.id }).eq("id", booking.id);
          if (saveError) throw saveError;
        }
      } catch { calendarWarning = "Date corrected in the app. Google Calendar could not be updated; use Retry calendar update."; }
      return reply({ ...result, calendar_warning: calendarWarning });
    }

    // All other actions require authentication
    const serviceAccountKeyStr = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY");
    if (!serviceAccountKeyStr) throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not configured");

    let serviceAccountKey: any;
    try {
      serviceAccountKey = JSON.parse(serviceAccountKeyStr);
    } catch (parseErr) {
      console.error("Failed to parse GOOGLE_SERVICE_ACCOUNT_KEY. Length:", serviceAccountKeyStr.length, "First 20 chars:", serviceAccountKeyStr.substring(0, 20));
      return new Response(
        JSON.stringify({ error: "Server configuration error: The Google Service Account Key is not valid JSON. Please re-enter the secret with the raw JSON content from your .json key file." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // list_slots is a read-only action that does NOT require authentication
    // so that public/guest users can see real-time availability
    if (action === "list_slots") {
      const { date, open_time, close_time, bay_id, city, admin_mode } = params;
      const slotAdmin = createAdminClient();
      const slotBay = await loadBay(slotAdmin, bay_id);
      const slotMode = await cityBookingMode(slotAdmin, slotBay?.city ?? city);
      if (slotMode.source === "app") {
        if (!slotBay || !slotBay.is_active) {
          return new Response(JSON.stringify({ error: "This bay is not available" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        // Customers see a time as open when any bay of the chosen type is free;
        // staff (admin_mode) see the specific bay they picked.
        const offset = getUtcOffsetForTz(`${date}T${open_time}:00`, slotMode.timezone);
        const dayStartMs = new Date(`${date}T${open_time}:00${offset}`).getTime();
        const dayEndMs = new Date(`${date}T${close_time}:00${offset}`).getTime();
        const [candidates, busy] = await Promise.all([
          candidateBayIds(slotAdmin, slotBay, !!admin_mode),
          busyRanges(slotAdmin, slotBay.city, new Date(dayStartMs).toISOString(), new Date(dayEndMs).toISOString()),
        ]);
        const slots = computeSlots({ dayStartMs, dayEndMs, nowMs: Date.now(), adminMode: !!admin_mode, candidateBayIds: candidates, busy });
        return new Response(JSON.stringify({ slots }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      // Never trust a caller-chosen calendar: always use the bay's configured one.
      const calendar_email = await resolveCalendarEmail(slotAdmin, { bay_id, city });
      if (!calendar_email) {
        return new Response(
          JSON.stringify({ error: "Unable to resolve calendar for this bay" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const accessToken = await getAccessToken(serviceAccountKey);

      // Get the calendar's actual timezone
      const calTz = await getCalendarTimezone(accessToken, calendar_email);
      const offset = getUtcOffsetForTz(`${date}T${open_time}:00`, calTz);

      const timeMin = `${date}T${open_time}:00${offset}`;
      const timeMax = `${date}T${close_time}:00${offset}`;

      const events = await listEvents(accessToken, calendar_email, timeMin, timeMax);

      const busy: { start: number; end: number }[] = events.map((e: any) => ({
        start: new Date(e.start.dateTime || e.start.date).getTime(),
        end: new Date(e.end.dateTime || e.end.date).getTime(),
      }));

      const dayStart = new Date(`${date}T${open_time}:00${offset}`).getTime();
      const dayEnd = new Date(`${date}T${close_time}:00${offset}`).getTime();
      const slots: { time: string; available: boolean }[] = [];

      // Calculate earliest bookable slot: next :00 or :30 strictly after now (in UTC)
      // We work entirely in UTC millis — dayStart/dayEnd are already correct UTC timestamps
      const now = Date.now();
      // Round "now" up to the next :00 or :30 boundary (in real UTC time)
      const nowDate = new Date(now);
      const utcMins = nowDate.getUTCMinutes();
      let earliest: number;
      if (utcMins < 30) {
        earliest = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate(), nowDate.getUTCHours(), 30, 0, 0);
      } else {
        earliest = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate(), nowDate.getUTCHours() + 1, 0, 0, 0);
      }

      // Last bookable start = close - 60min (minimum bookings are 1 hour)
      const lastStart = dayEnd - 60 * 60 * 1000;
      for (let t = dayStart; t <= lastStart; t += 30 * 60 * 1000) {
        const slotEnd = t + 30 * 60 * 1000;
        const isBusy = busy.some((b) => t < b.end && slotEnd > b.start);
        // admin_mode allows booking past-today slots (walk-ins entered after the fact).
        const isPast = !admin_mode && t < earliest;
        slots.push({
          time: new Date(t).toISOString(),
          available: !isBusy && !isPast,
        });
      }

      return new Response(JSON.stringify({ slots }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // All other actions require authentication
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !authUser) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = authUser.id;

    const accessToken = await getAccessToken(serviceAccountKey);

    // list_slots is handled above (before auth check) — this block is intentionally removed

    // Staff retry for the view-only Google copy of an app-calendar booking.
    if (action === "sync_booking_to_google") {
      const adminClient = createAdminClient();
      const { data: booking } = await adminClient
        .from("bookings")
        .select("id, city, bay_id, user_id, start_time, end_time, session_type, num_players, status, calendar_event_id, parent_booking_id")
        .eq("id", String(params.booking_id ?? ""))
        .maybeSingle();
      if (!booking) return new Response(JSON.stringify({ error: "Booking not found" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const { data: allowed } = await adminClient.rpc("has_city_access", { _user_id: userId, _city: booking.city });
      if (!allowed) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (booking.calendar_event_id || booking.parent_booking_id) {
        try {
          if (booking.calendar_event_id && !booking.parent_booking_id) {
            const calendar = await resolveCalendarEmail(adminClient, { bay_id: booking.bay_id, city: booking.city });
            if (!calendar) throw new Error("Calendar unavailable");
            const mode = await cityBookingMode(adminClient, booking.city);
            await patchEventTimes(accessToken, calendar, booking.calendar_event_id, booking.start_time, booking.end_time, mode.timezone);
          }
          const result = await refreshBookingHeadcount(adminClient, accessToken, booking.id);
          return new Response(JSON.stringify({ status: "synced", ...result }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch (error) {
          return new Response(JSON.stringify({ error: (error as Error).message }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
      if (booking.parent_booking_id || !["confirmed", "pending"].includes(booking.status)) {
        return new Response(JSON.stringify({ error: "This booking does not need a calendar entry" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const calendarEmail = await resolveCalendarEmail(adminClient, { bay_id: booking.bay_id, city: booking.city });
      if (!calendarEmail) return new Response(JSON.stringify({ error: "No Google Calendar is set up for this bay or city" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const bay = await loadBay(adminClient, booking.bay_id);
      const who = await resolveProfileDisplayName(adminClient, booking.user_id);
      const isCoaching = booking.session_type === "coaching";
      try {
        const calTz = await getCalendarTimezone(accessToken, calendarEmail);
        const calEvent = await createEvent(
          accessToken, calendarEmail,
          `${bay?.name || booking.city} - ${who || "Booking"}${isCoaching ? " (Coaching)" : ""}`,
          booking.start_time, booking.end_time, calTz,
          headcountDescription("Copy of a Golfer's Edge booking. The app calendar is the record of truth.", booking),
        );
        await adminClient.from("bookings").update({ calendar_event_id: calEvent.id }).eq("id", booking.id).is("calendar_event_id", null);
        await refreshBookingHeadcount(adminClient, accessToken, booking.id);
        return new Response(JSON.stringify({ status: "synced" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      } catch (e) {
        console.error(`[calendar-sync] sync_booking_to_google failed booking=${booking.id}: ${(e as Error).message}`);
        return new Response(JSON.stringify({ error: "Google Calendar did not accept the entry. Please try again later." }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // Staff keep the view-only Google copy of their city's block-outs in step with the app.
    if (action === "sync_blockouts_to_google") {
      const reply = (payload: object, status = 200) => new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const city = typeof params.city === "string" ? params.city.trim() : "";
      if (!city || city.length > 100) return reply({ error: "City is required" });
      const adminClient = createAdminClient();
      const { data: allowed } = await adminClient.rpc("has_city_access", { _user_id: userId, _city: city });
      if (!allowed) return reply({ error: "Unauthorized" }, 403);
      const mode = await cityBookingMode(adminClient, city);
      // Cities still on Google availability would be blocked by these entries, so they are never copied there.
      if (mode.source !== "app") return reply({ status: "skipped" });
      try {
        const inputs = await loadBlockoutMirrorInputs(adminClient, city, mode.timezone);
        const result = await applyBlockoutMirrorPlan(planBlockoutMirror(inputs), googleEventsPort(accessToken), blockoutMirrorStore(adminClient, city));
        return reply(result.failed
          ? { ...result, error: "Some blocked times could not be copied to Google Calendar. Please try again later." }
          : { status: "synced", ...result });
      } catch (e) {
        console.error(`[calendar-sync] sync_blockouts_to_google failed city=${city}: ${(e as Error).message}`);
        return reply({ error: "Google Calendar did not accept the blocked times. Please try again later." });
      }
    }

    if (action === "create_booking") {
      const { start_time, end_time, city, bay_id, bay_name, display_name, session_type, payment_method, user_id_override, parent_booking_id } = params;
      const numPlayers = validateHeadcount(params.num_players, session_type);
      // Hours are charged for the slot actually reserved, never a caller-supplied duration.
      const duration_minutes = bookingDurationMinutes(String(start_time ?? ""), String(end_time ?? ""));
      if (duration_minutes === null || (params.duration_minutes != null && Number(params.duration_minutes) !== duration_minutes)) {
        return new Response(JSON.stringify({ error: "Invalid booking time range" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      // Paid bookings are created only by the payment webhook after checkout.
      if (payment_method && payment_method !== "hours") {
        return new Response(JSON.stringify({ error: "Paid bookings must be made through checkout" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const isParticipant = !!parent_booking_id;

      // Never trust a caller-chosen calendar: always use the bay's configured one.
      let calendar_email: string | null = null;

      // If an admin/site_admin is booking on behalf of a member, use their user_id
      const { data: callerIsStaff } = await createAdminClient().rpc("is_admin_or_site_admin", { _user_id: userId });
      let bookingUserId = userId;
      if (user_id_override && user_id_override !== userId && callerIsStaff) {
        bookingUserId = user_id_override;
      }
      if (!callerIsStaff) {
        if (!await memberAgeConsentAllowed(createAdminClient(), userId)) {
          return new Response(JSON.stringify({ error: "Please complete the age and policy check in your account before booking." }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      const requestedBay = await loadBay(createAdminClient(), bay_id);
      const bookingMode = await cityBookingMode(createAdminClient(), requestedBay?.city ?? city);
      const appCalendar = bookingMode.source === "app";
      if (appCalendar && (!requestedBay || !requestedBay.is_active)) {
        return new Response(JSON.stringify({ error: "This bay is not available" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Resolve the calendar mailbox server-side from the bay; callers cannot choose it.
      // App-calendar cities only copy bookings to Google, so a missing calendar is not fatal.
      calendar_email = await resolveCalendarEmail(createAdminClient(), { bay_id, city });
      if (!calendar_email && !appCalendar) {
        return new Response(
          JSON.stringify({ error: "Unable to resolve calendar for this bay" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // If payment was made via a gateway (e.g. Razorpay), skip hours check/deduction
      const paidViaGateway = !!payment_method && payment_method !== "hours";

      // Get the calendar's timezone for consistent formatting
      const calTz = appCalendar ? bookingMode.timezone : await getCalendarTimezone(accessToken, calendar_email!);

      // Customers may only book inside the bay's opening hours; staff may override.
      if (!callerIsStaff && !isParticipant) {
        const hoursError = bay_id
          ? await customerOpeningHoursError(createAdminClient(), {
              bayId: bay_id, startIso: start_time, endIso: end_time, timeZone: calTz, userId,
            })
          : "Please choose a bay";
        if (hoursError) {
          return new Response(JSON.stringify({ error: hoursError }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      // Get bay config for coaching mode
      let coachingMode = "instant";
      let coachingHours = 1;
      // Use adminClient for hours check and booking insert to avoid RLS issues with user_id_override
      const adminClient = createAdminClient();

      if (bay_id) {
        const { data: bayData } = await adminClient.from("bays").select("coaching_mode, coaching_hours").eq("id", bay_id).single();
        if (bayData) {
          coachingMode = bayData.coaching_mode || "instant";
          coachingHours = bayData.coaching_hours || 1;
        }
      }

      const isCoaching = session_type === "coaching";
      const needsApproval = isCoaching && coachingMode === "approval_required";
      const durationHours = duration_minutes / 60;
      // Coaching: coaching_hours is the per-hour multiplier (e.g. 2 means 2h deducted per 1h booked).
      // Scale by actual booking duration so multi-hour coaching sessions deduct correctly.
      // Practice: the bay's "hours used per hour booked" (1 unless staff changed it, e.g. Bunker Bay).
      const practiceHours = memberHoursForBay(requestedBay, durationHours);
      if (!isCoaching && practiceHours === null) {
        return new Response(JSON.stringify({ error: "Member hours can't be used for this bay. Please pay to book it." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const hoursNeeded = isCoaching ? coachingHours * durationHours : practiceHours!;

      // Only check/deduct balance for non-pending, non-gateway-paid bookings
      if (!needsApproval && !paidViaGateway) {
        const { data: hours } = await adminClient
          .from("member_hours")
          .select("*")
          .eq("user_id", bookingUserId)
          .maybeSingle();

        const remaining = (hours?.hours_purchased ?? 0) - (hours?.hours_used ?? 0);
        if (remaining < hoursNeeded) {
          return new Response(
            JSON.stringify({ error: `Insufficient hours. You have ${remaining}h, need ${hoursNeeded}h.` }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      // Check no overlap with existing bookings for this specific bay (both confirmed and pending block slots).
      // Skip overlap check for participant add-ons — they ride on an existing booking's slot.
      // App-calendar cities pick (and briefly hold) a free bay from app records instead.
      let insertHoldId: string | null = null;
      let bookedBayId: string | null = bay_id || null;
      let bayLabel = bay_name || city;
      if (appCalendar && !isParticipant) {
        const staffChoseBay = bookingUserId !== userId;
        const reservation = await reserveBay(adminClient, {
          bay: requestedBay!, exact: staffChoseBay, start: start_time, end: end_time, holdMinutes: INSERT_HOLD_MINUTES,
        });
        if (!reservation) {
          return new Response(
            JSON.stringify({ error: "This slot is no longer available. Please refresh and try again." }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        insertHoldId = reservation.hold_id;
        bookedBayId = reservation.bay_id;
        const bookedBay = bookedBayId === requestedBay!.id ? requestedBay : await loadBay(adminClient, bookedBayId);
        bayLabel = bookedBay?.name || bayLabel;
        calendar_email = await resolveCalendarEmail(adminClient, { bay_id: bookedBayId, city });
      } else if (!isParticipant) {
        const overlapQuery = adminClient
          .from("bookings")
          .select("*")
          .in("status", ["confirmed", "pending"])
          .gt("end_time", start_time)
          .lt("start_time", end_time);

        if (bay_id) {
          overlapQuery.eq("bay_id", bay_id);
        } else {
          overlapQuery.eq("city", city);
        }

        const { data: existingBookings } = await overlapQuery;

        if (existingBookings && existingBookings.length > 0) {
          return new Response(
            JSON.stringify({ error: "This slot is no longer available. Please refresh and try again." }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      // Defer Calendar event creation until AFTER the booking row is committed
      // so a slot collision (caught by bookings_no_overlap_per_bay) never leaks
      // an orphan Google Calendar event.
      const calSummary = needsApproval
        ? `⏳ Pending Coaching Approval - ${display_name || "Member"}`
        : `${bayLabel} - ${display_name || "Member"}${isCoaching ? " (Coaching)" : ""}`;
      const calDesc = needsApproval
        ? `Pending coaching approval for ${display_name || "Member"} via Golfer's Edge`
        : `Booked by ${display_name || "Member"} via Golfer's Edge${isCoaching ? " - Coaching Session" : ""}`;

      // Create booking record FIRST (calendar_event_id added after).
      const bookingStatus = needsApproval ? "pending" : "confirmed";
      const noteSuffix = isParticipant ? "[Participant add-on]" : null;
      const bookingInsert: any = {
        user_id: bookingUserId,
        city,
        start_time,
        end_time,
        duration_minutes,
        status: bookingStatus,
        calendar_event_id: null,
        session_type: session_type || "practice",
        num_players: numPlayers,
        parent_booking_id: parent_booking_id || null,
        note: noteSuffix,
      };
      if (bookedBayId) bookingInsert.bay_id = bookedBayId;


      const { data: booking, error: bookingError } = await adminClient.from("bookings").insert(bookingInsert).select().single();
      await releaseHold(adminClient, insertHoldId);
      if (bookingError) {
        if ((bookingError as any).code === "23P01") {
          console.warn(`[calendar-sync v3] create_booking db_overlap_blocked user=${bookingUserId} bay=${bay_id} start=${start_time}`);
          return new Response(
            JSON.stringify({ error: "This slot is no longer available. Please refresh and try again." }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        throw bookingError;
      }

      // Create Google Calendar event AFTER booking is committed, then patch the id.
      let calEventId: string | null = null;
      if (!isParticipant && calendar_email) {
        try {
          const calEvent = await createEvent(accessToken, calendar_email, calSummary, start_time, end_time, calTz, headcountDescription(calDesc, booking));
          calEventId = calEvent.id;
          await adminClient.from("bookings").update({ calendar_event_id: calEventId }).eq("id", booking.id);
        } catch (calErr) {
          console.error(`[calendar-sync v3] create_booking calendar event failed booking=${booking.id}: ${(calErr as Error).message}`);
        }
      }


      // Deduct hours only for instant bookings that were NOT paid via gateway
      if (!needsApproval && !paidViaGateway) {

        const { data: hours } = await adminClient
          .from("member_hours")
          .select("*")
          .eq("user_id", bookingUserId)
          .single();

        await adminClient
          .from("member_hours")
          .update({ hours_used: (hours?.hours_used ?? 0) + hoursNeeded })
          .eq("user_id", bookingUserId);

        const { data: htxn } = await adminClient.from("hours_transactions").insert({
          user_id: bookingUserId,
          booking_id: booking.id,
          type: "deduction",
          hours: hoursNeeded,
          note: `${isCoaching ? "Coaching" : "Bay"} booking - ${bayLabel} - ${formatShortDate(start_time, calTz)}`,
          created_by: userId,
        }).select("id").single();

        // Create revenue transaction for hours deduction
        try {
          await adminClient.from("revenue_transactions").insert({
            transaction_type: "hours_deduction",
            amount: 0,
            currency: "INR",
            user_id: bookingUserId,
            booking_id: booking.id,
            hours_transaction_id: htxn?.id || null,
            description: `${isCoaching ? "Coaching" : "Bay"} booking (${hoursNeeded}h) - ${bayLabel}`,
            status: "confirmed",
          });
        } catch (e) {
          console.error("Failed to create revenue transaction for hours deduction:", (e as Error).message);
        }

        const remaining = (hours?.hours_purchased ?? 0) - (hours?.hours_used ?? 0) - hoursNeeded;

        await adminClient.from("notifications").insert({
          user_id: bookingUserId,
          title: isCoaching ? "Coaching Booked!" : "Bay Booked!",
          message: `Your ${bayLabel} ${isCoaching ? "coaching session" : "bay"} has been booked for ${formatDateTime(start_time, calTz)} (${hoursNeeded}h). ${remaining}h remaining.`,
          type: "booking",
        });

        // Check low hours threshold from admin config
        let lowHoursThreshold = 2;
        try {
          const { data: thresholdConfig } = await adminClient.from("admin_config").select("value").eq("key", "low_hours_threshold").single();
          if (thresholdConfig?.value) lowHoursThreshold = parseFloat(thresholdConfig.value);
        } catch (_) {}

        if (remaining <= lowHoursThreshold && remaining >= 0) {
          await adminClient.from("notifications").insert({
            user_id: bookingUserId,
            title: "⚠️ Low Hours Balance",
            message: `You have only ${remaining}h remaining. Consider purchasing more hours.`,
            type: "warning",
          });
          // Send low hours alert email
          try {
            await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-notification-email`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
              },
              body: JSON.stringify({
                user_id: bookingUserId,
                template: "low_hours_alert",
                subject: "Low Hours Alert",
                data: {
                  hours_remaining: remaining,
                  purchase_url: "https://golfersedge.golf-collective.com/dashboard",
                },
              }),
            });
          } catch (e) {
            console.error("Failed to send low hours alert email:", (e as Error).message);
          }
        }
        // Member confirmation email + admin alerts (shared logic)
        const addToCalendarUrlMember = await generateAddToCalendarUrl(adminClient, booking.id, {
          start: start_time,
          end: end_time,
          summary: `${isCoaching ? "Coaching" : "Bay"} Booking — ${bayLabel}`,
          description: `Your ${isCoaching ? "coaching session" : "bay booking"} at ${bayLabel} is confirmed.`,
          location: `${bayLabel}, ${city}`,
        });
        await sendBookingConfirmedNotifications(
          adminClient,
          {
            bookingId: booking.id,
            userId: bookingUserId,
            city,
            bayLabel,
            isCoaching,
            dateLabel: formatDate(start_time, calTz),
            timeLabel: formatTimeRange(start_time, end_time, calTz),
            dateTimeLabel: formatDateTime(start_time, calTz),
            duration: `${hoursNeeded}h`,
            hoursRemaining: `${remaining}h`,
            addToCalendarUrl: addToCalendarUrlMember,
            memberNameFallback: display_name || "A member",
          },
          bookingNotifyHelpers,
        );
      } else if (paidViaGateway && !needsApproval) {
        // Gateway-paid booking — no hours deduction, just notifications

        await adminClient.from("notifications").insert({
          user_id: bookingUserId,
          title: isCoaching ? "Coaching Booked!" : "Bay Booked!",
          message: `Your ${bayLabel} ${isCoaching ? "coaching session" : "bay"} has been booked for ${formatDateTime(start_time, calTz)} (${hoursNeeded}h). Payment confirmed via ${payment_method}.`,
          type: "booking",
        });

        // Member confirmation email + admin alerts (shared logic)
        const addToCalendarUrlGateway = await generateAddToCalendarUrl(adminClient, booking.id, {
          start: start_time,
          end: end_time,
          summary: `${isCoaching ? "Coaching" : "Bay"} Booking — ${bayLabel}`,
          description: `Your ${isCoaching ? "coaching session" : "bay booking"} at ${bayLabel} is confirmed.`,
          location: `${bayLabel}, ${city}`,
        });
        await sendBookingConfirmedNotifications(
          adminClient,
          {
            bookingId: booking.id,
            userId: bookingUserId,
            city,
            bayLabel,
            isCoaching,
            dateLabel: formatDate(start_time, calTz),
            timeLabel: formatTimeRange(start_time, end_time, calTz),
            dateTimeLabel: formatDateTime(start_time, calTz),
            duration: `${hoursNeeded}h`,
            hoursRemaining: "N/A (paid via gateway)",
            addToCalendarUrl: addToCalendarUrlGateway,
            memberNameFallback: display_name || "A member",
            paymentMethod: payment_method,
          },
          bookingNotifyHelpers,
        );
      } else {
        // Pending coaching notification
        await adminClient.from("notifications").insert({
          user_id: bookingUserId,
          title: "🕐 Coaching Pending Approval",
          message: `Your coaching session at ${bayLabel} on ${formatDateTime(start_time, calTz)} is awaiting admin approval.`,
          type: "booking",
        });

        // Notify admins + site-admins
        const notifyIds = await getAdminAndSiteAdminIds(adminClient, city);
        await notifyAdminsInApp(adminClient, notifyIds, "📋 New Coaching Request", `${display_name || "A member"} has requested a coaching session at ${bayLabel} on ${formatDateTime(start_time, calTz)}. Please approve or reject.`, `/admin?tab=bookinglogs&status=pending&type=coaching`);

        // Send pending coaching email to user
        try {
          await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-notification-email`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            },
            body: JSON.stringify({
              user_id: bookingUserId,
              template: "coaching_pending",
              subject: "🕐 Coaching Session Pending Approval",
              data: {
                city,
                bay: bayLabel,
                date: formatDate(start_time, calTz),
                time: formatTimeRange(start_time, end_time, calTz),
                duration: `${duration_minutes / 60}h`,
              },
            }),
          });
        } catch (e) {
          console.error("Failed to send pending coaching email:", (e as Error).message);
        }

        // Send coaching request email to admins + site-admins
        await notifyAdmins(adminClient, notifyIds, "admin_coaching_request", "🕐 Coaching Request — Action Required", {
          member_name: display_name || "A member",
          city,
          bay: bayLabel,
          date: formatDate(start_time, calTz),
          time: formatTimeRange(start_time, end_time, calTz),
          duration: `${duration_minutes / 60}h`,
        });
      }

      const headcountWarning = await refreshParentHeadcount(adminClient, accessToken, parent_booking_id);
      return new Response(JSON.stringify({ booking, calendar_warning: headcountWarning }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "approve_booking") {
      const { booking_id } = params;

      // Admins and site admins may decide coaching requests; city scope is checked below.
      const adminClient = createAdminClient();
      const { data: isAdminOrSiteAdmin } = await supabase.rpc("is_admin_or_site_admin", { _user_id: userId });
      if (!isAdminOrSiteAdmin) {
        return new Response(JSON.stringify({ error: "Admin or site admin access required" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: booking } = await adminClient
        .from("bookings")
        .select("*")
        .eq("id", booking_id)
        .eq("status", "pending")
        .single();

      if (!booking) {
        return new Response(JSON.stringify({ error: "Pending booking not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: hasCityAccess } = await supabase.rpc("has_city_access", { _user_id: userId, _city: booking.city });
      if (!hasCityAccess) {
        return new Response(JSON.stringify({ error: "You do not have access to this city" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Get bay info for coaching hours
      let coachingHours = 1;
      let coachingCancellationRefundHours = 0;
      let calendarEmail: string | null = null;
      let bayName = booking.city;
      if (booking.bay_id) {
        const { data: bay } = await adminClient.from("bays").select("coaching_hours, coaching_cancellation_refund_hours, calendar_email, name").eq("id", booking.bay_id).single();
        if (bay) {
          coachingHours = bay.coaching_hours || 1;
          coachingCancellationRefundHours = bay.coaching_cancellation_refund_hours ?? 0;
          calendarEmail = bay.calendar_email;
          bayName = bay.name || booking.city;
        }
      }

      // Get the calendar's timezone for consistent formatting
      const calTz = calendarEmail ? await getCalendarTimezone(accessToken, calendarEmail) : "UTC";

      const durationHoursApprove = booking.duration_minutes / 60;
      const hoursNeeded = booking.session_type === "coaching" ? coachingHours * durationHoursApprove : durationHoursApprove;

      // Check balance
      const { data: hours } = await adminClient
        .from("member_hours")
        .select("*")
        .eq("user_id", booking.user_id)
        .single();

      const remaining = (hours?.hours_purchased ?? 0) - (hours?.hours_used ?? 0);
      if (remaining < hoursNeeded) {
        return new Response(
          JSON.stringify({ error: `User has insufficient hours (${remaining}h available, ${hoursNeeded}h needed).` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Update booking status
      await adminClient.from("bookings").update({ status: "confirmed" }).eq("id", booking_id);

      // Deduct hours
      await adminClient
        .from("member_hours")
        .update({ hours_used: (hours?.hours_used ?? 0) + hoursNeeded })
        .eq("user_id", booking.user_id);

      const { data: htxn } = await adminClient.from("hours_transactions").insert({
        user_id: booking.user_id,
        booking_id: booking_id,
        type: "deduction",
        hours: hoursNeeded,
        note: `Coaching approved - ${bayName} - ${formatShortDate(booking.start_time, calTz)}`,
        created_by: userId,
      }).select("id").single();

      // Revenue transaction for coaching approval
      try {
        await adminClient.from("revenue_transactions").insert({
          transaction_type: "hours_deduction",
          amount: 0,
          currency: "INR",
          user_id: booking.user_id,
          booking_id: booking_id,
          hours_transaction_id: htxn?.id || null,
          description: `Coaching approved (${hoursNeeded}h) - ${bayName}`,
          status: "confirmed",
        });
      } catch (e) {
        console.error("Failed to create revenue transaction for coaching approval:", (e as Error).message);
      }

      // Update calendar event title
      if (booking.calendar_event_id && calendarEmail) {
        try {
          const displayName = await resolveProfileDisplayName(adminClient, booking.user_id, "Member");
          await updateEvent(
            accessToken,
            calendarEmail,
            booking.calendar_event_id,
            `${bayName} - ${displayName} (Coaching)`,
            headcountDescription(`Coaching session for ${displayName} - Approved`, booking)
          );
        } catch (e) {
          console.error("Failed to update calendar event:", (e as Error).message);
        }
      }

      // Notify user
      const newRemaining = remaining - hoursNeeded;
      await adminClient.from("notifications").insert({
        user_id: booking.user_id,
        title: "✅ Coaching Approved!",
        message: `Your coaching session at ${bayName} on ${formatDateTime(booking.start_time, calTz)} has been approved. ${hoursNeeded}h deducted. ${newRemaining}h remaining.`,
        type: "booking",
      });

      // Send approval email
      try {
        await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-notification-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            user_id: booking.user_id,
            template: "coaching_approved",
            subject: "✅ Coaching Session Approved!",
            data: {
              bay: bayName,
              city: booking.city,
              date: formatDate(booking.start_time, calTz),
              time: formatTimeRange(booking.start_time, booking.end_time, calTz),
              hours_deducted: `${hoursNeeded}h`,
              hours_remaining: `${newRemaining}h`,
              cancellation_penalty: (() => {
                const penalty = hoursNeeded - coachingCancellationRefundHours;
                return penalty > 0 ? `${penalty}h` : null;
              })(),
              cancellation_refund: `${coachingCancellationRefundHours}h`,
            },
          }),
        });
      } catch (e) {
        console.error("Failed to send approval email:", (e as Error).message);
      }
      try {
        await sendWhatsAppNotification("coaching_status_update", booking_id);
      } catch (e) {
        console.error("Failed to send coaching approval WhatsApp:", (e as Error).message);
      }

      const headcountWarning = await refreshParentHeadcount(adminClient, accessToken, booking.parent_booking_id);
      return new Response(JSON.stringify({ success: true, calendar_warning: headcountWarning }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "reject_booking") {
      const { booking_id, reject_message } = params;

      const adminClient = createAdminClient();
      const { data: isAdminOrSiteAdmin } = await supabase.rpc("is_admin_or_site_admin", { _user_id: userId });
      if (!isAdminOrSiteAdmin) {
        return new Response(JSON.stringify({ error: "Admin or site admin access required" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: booking } = await adminClient
        .from("bookings")
        .select("*")
        .eq("id", booking_id)
        .eq("status", "pending")
        .single();

      if (!booking) {
        return new Response(JSON.stringify({ error: "Pending booking not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: hasCityAccess } = await supabase.rpc("has_city_access", { _user_id: userId, _city: booking.city });
      if (!hasCityAccess) {
        return new Response(JSON.stringify({ error: "You do not have access to this city" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Get calendar email
      let calendarEmail: string | null = null;
      let bayName = booking.city;
      if (booking.bay_id) {
        const { data: bay } = await adminClient.from("bays").select("calendar_email, name").eq("id", booking.bay_id).single();
        if (bay) {
          calendarEmail = bay.calendar_email;
          bayName = bay.name || booking.city;
        }
      }

      // Get the calendar's timezone for consistent formatting
      const calTz = calendarEmail ? await getCalendarTimezone(accessToken, calendarEmail) : "UTC";

      // Cancel calendar event to free slot
      if (booking.calendar_event_id && calendarEmail) {
        try {
          await deleteEvent(accessToken, calendarEmail, booking.calendar_event_id);
          await supabase.from("bookings").update({ calendar_event_id: null }).eq("id", booking_id);
        } catch (e) {
          console.error("Failed to cancel calendar event:", (e as Error).message);
        }
      }

      // Update booking status with optional note
      const updateData: Record<string, string> = { status: "rejected" };
      if (reject_message) updateData.note = reject_message;
      await adminClient.from("bookings").update(updateData).eq("id", booking_id);

      // Notify user
      const noteText = reject_message ? ` Admin note: ${reject_message}` : "";
      await adminClient.from("notifications").insert({
        user_id: booking.user_id,
        title: "❌ Coaching Request Rejected",
        message: `Your coaching session request at ${bayName} on ${formatDateTime(booking.start_time, calTz)} has been declined. No hours were deducted.${noteText}`,
        type: "booking",
      });

      // Send rejection email
      try {
        await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-notification-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            user_id: booking.user_id,
            template: "coaching_rejected",
            subject: "❌ Coaching Session Declined",
            data: {
              bay: bayName,
              city: booking.city,
              date: formatDate(booking.start_time, calTz),
              time: formatTimeRange(booking.start_time, booking.end_time, calTz),
              admin_note: reject_message || "",
            },
          }),
        });
      } catch (e) {
        console.error("Failed to send rejection email:", (e as Error).message);
      }
      try {
        await sendWhatsAppNotification("coaching_status_update", booking_id);
      } catch (e) {
        console.error("Failed to send coaching rejection WhatsApp:", (e as Error).message);
      }

      const headcountWarning = await refreshParentHeadcount(adminClient, accessToken, booking.parent_booking_id);
      return new Response(JSON.stringify({ success: true, calendar_warning: headcountWarning }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "cancel_booking") {
      const { booking_id, disposition } = params;

      const { data: booking } = await supabase
        .from("bookings")
        .select("*")
        .eq("id", booking_id)
        .eq("user_id", userId)
        .single();

      if (!booking) {
        return new Response(JSON.stringify({ error: "Booking not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Get calendar email, bay name, and coaching hours
      const adminClient = createAdminClient();

      let paidCancellation;
      try {
        paidCancellation = await cancelPaidBooking(adminClient, booking_id, userId, disposition || "advance_credit", false);
      } catch (error) {
        return new Response(JSON.stringify({ error: (error as Error).message }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Legacy hours/manual policy; paid cancellation validates this under lock.
      if (!paidCancellation && booking.status === "confirmed") {
        // Fetch cancellation window from admin_config (default 24h)
        let cancellationWindowHours = 24;
        const { data: configRow } = await adminClient
          .from("admin_config")
          .select("value")
          .eq("key", "cancellation_window_hours")
          .single();
        if (configRow?.value) {
          const parsed = parseFloat(configRow.value);
          if (!isNaN(parsed) && parsed >= 0) cancellationWindowHours = parsed;
        }

        const hoursUntil = (new Date(booking.start_time).getTime() - Date.now()) / (1000 * 60 * 60);
        if (hoursUntil < cancellationWindowHours) {
          return new Response(
            JSON.stringify({ error: `Cancellations must be made at least ${cancellationWindowHours} hours in advance.` }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
      let bayName = booking.city;
      let coachingHours = 1;
      let coachingCancellationRefundHours: number | null = null;
      if (booking.bay_id) {
        const { data: bay } = await adminClient.from("bays").select("name, coaching_hours, coaching_cancellation_refund_hours").eq("id", booking.bay_id).single();
        if (bay) {
          bayName = bay.name || booking.city;
          coachingHours = bay.coaching_hours || 1;
          coachingCancellationRefundHours = bay.coaching_cancellation_refund_hours ?? null;
        }
      }

      const calendarEmail = await resolveCalendarEmail(adminClient, { bay_id: booking.bay_id, city: booking.city });

      // Get the calendar's timezone for consistent formatting
      const calTz = calendarEmail ? await getCalendarTimezone(accessToken, calendarEmail) : "UTC";

      // Cancel calendar event
      const calendarCancelError = await cancelBookingCalendarEvent(adminClient, accessToken, booking);

      // Atomically mark booking cancelled + claw back loyalty points in one DB transaction
      const { data: cancelResult, error: cancelErr } = paidCancellation
        ? { data: paidCancellation, error: null }
        : await adminClient.rpc("cancel_booking_with_clawback", { p_booking_id: booking_id, p_cancelled_by: userId });
      if (cancelErr) {
        console.error("cancel_booking_with_clawback RPC failed:", cancelErr);
        return new Response(
          JSON.stringify({ error: `Failed to cancel booking: ${cancelErr.message || "database error"}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if ((cancelResult as any)?.error) {
        return new Response(
          JSON.stringify({ error: (cancelResult as any).error }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if ((cancelResult as any)?.already_cancelled) {
        const repairResult = await repairCancelledBookingCalendarEvent(adminClient, accessToken, booking_id);
        return new Response(JSON.stringify({ ...repairResult, ...paidCancellation }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Refund hours only if was confirmed (pending bookings never had hours deducted)
      let hoursRefunded = 0;
      if (!paidCancellation && booking.status === "confirmed") {
        const isCoaching = booking.session_type === "coaching";
        const durationHoursCancel = booking.duration_minutes / 60;
        // Coaching: refund cap is per-hour (capped at coaching_hours), then scaled by duration.
        // Practice: refund full duration.
        const hoursToRefund = isCoaching
          ? Math.min(coachingCancellationRefundHours ?? coachingHours, coachingHours) * durationHoursCancel
          : durationHoursCancel;
        hoursRefunded = hoursToRefund;

        const { data: memberHours } = await adminClient
          .from("member_hours")
          .select("*")
          .eq("user_id", userId)
          .single();

        if (memberHours) {
          await adminClient
            .from("member_hours")
            .update({ hours_used: Math.max(0, memberHours.hours_used - hoursToRefund) })
            .eq("user_id", userId);
        }

        const { data: refundTxn, error: txError } = await adminClient.from("hours_transactions").insert({
          user_id: userId,
          type: "refund",
          hours: hoursToRefund,
          note: `Cancellation refund - ${bayName} - ${formatShortDate(booking.start_time, calTz)}`,
          created_by: userId,
        }).select("id").single();
        if (txError) console.error("Failed to insert refund transaction:", txError);

        // No revenue row for an hours refund: no money moved. The hours ledger
        // above is the record. Zero-value refund rows only added noise to the
        // revenue reports.
      }

      // Reverse paid revenue with disposition handling (advance_credit vs external_refund)
      const dispositionResult = paidCancellation ? { reversed: true, error: undefined } : await handleCancellationDisposition(
        adminClient,
        booking,
        disposition || "advance_credit",
      );
      if (dispositionResult.error) {
        console.error(`Cancellation disposition issue for booking ${booking.id}: ${dispositionResult.error}`);
      }

      // Loyalty clawback is handled atomically in cancel_booking_with_clawback RPC above
      const pointsClawedBack = (cancelResult as any)?.points_clawed_back ?? 0;

      // User notification
      await adminClient.from("notifications").insert({
        user_id: userId,
        title: "Booking Cancelled",
        message: `Your ${booking.session_type === "coaching" ? "coaching" : "bay"} booking at ${bayName} on ${formatDateTime(booking.start_time, calTz)} has been cancelled.${hoursRefunded > 0 ? ` ${hoursRefunded}h refunded.` : ""}`,
        type: "booking",
      });

      // Admin + site-admin notifications (in-app + email)
      const displayName = await resolveProfileDisplayName(adminClient, userId, "A member");
      const notifyIds = await getAdminAndSiteAdminIds(adminClient, booking.city, userId);
      await notifyAdminsInApp(adminClient, notifyIds, "🚫 Booking Cancelled", `${displayName} cancelled their ${booking.session_type === "coaching" ? "coaching" : "bay"} booking at ${bayName} on ${formatDateTime(booking.start_time, calTz)}.${hoursRefunded > 0 ? ` ${hoursRefunded}h refunded.` : ""}`);
      await notifyAdmins(adminClient, notifyIds, "admin_booking_cancelled", "🚫 Booking Cancelled by Member", {
        member_name: displayName,
        city: booking.city,
        bay: bayName,
        date: formatDate(booking.start_time, calTz),
        time: formatTime(booking.start_time, calTz),
        session_type: booking.session_type,
        hours_refunded: hoursRefunded,
        cancelled_by: "member",
      });

      // Send cancellation email to user
      const removeFromCalendarUrl = await generateCancelCalendarUrl(adminClient, booking_id, {
        start: booking.start_time,
        end: booking.end_time,
        summary: `${booking.session_type === "coaching" ? "Coaching" : "Bay"} Booking — ${bayName}`,
        location: `${bayName}, ${booking.city}`,
      });
      // Detect whether booking was paid with money or hours
      const { data: paidTx } = await adminClient
        .from("revenue_transactions")
        .select("amount, currency")
        .eq("booking_id", booking_id)
        .in("transaction_type", ["payment", "guest_booking"])
        .gt("amount", 0)
        .maybeSingle();
      const paymentMethod = paidTx ? "paid" : "hours";

      try {
        await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-notification-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({
            user_id: userId,
            template: "booking_cancelled",
            subject: "🚫 Booking Cancelled",
            data: {
              bay: bayName,
              city: booking.city,
              date: formatDate(booking.start_time, calTz),
              time: formatTime(booking.start_time, calTz),
              duration: `${booking.duration_minutes} min`,
              hours_refunded: hoursRefunded,
              payment_method: paymentMethod,
              amount_paid: paidTx?.amount || null,
              currency: paidTx?.currency || "INR",
              remove_from_calendar_url: removeFromCalendarUrl,
            },
          }),
        });
      } catch (e) {
        console.error("Failed to send cancellation email:", (e as Error).message);
      }

      const headcountWarning = await refreshParentHeadcount(adminClient, accessToken, booking.parent_booking_id);
      return new Response(JSON.stringify({ success: true, ...paidCancellation, calendar_warning: calendarCancelError || headcountWarning }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Admin cancel booking — bypasses user ownership check and cancellation window
    if (action === "admin_cancel_booking") {
      const { booking_id, disposition } = params;
      const adminClient = createAdminClient();

      // Verify caller is admin or site_admin
      const { data: isAdminOrSiteAdmin } = await supabase.rpc("is_admin_or_site_admin", { _user_id: userId });
      if (!isAdminOrSiteAdmin) {
        return new Response(JSON.stringify({ error: "Admin access required" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: booking } = await adminClient
        .from("bookings")
        .select("*")
        .eq("id", booking_id)
        .single();

      if (!booking) {
        return new Response(JSON.stringify({ error: "Booking not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // For site_admins, verify city access
      const { data: hasCityAccess } = await supabase.rpc("has_city_access", { _user_id: userId, _city: booking.city });
      if (!hasCityAccess) {
        return new Response(JSON.stringify({ error: "You do not have access to this city" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let paidCancellation;
      try {
        paidCancellation = await cancelPaidBooking(adminClient, booking_id, userId, disposition || "advance_credit", true);
      } catch (error) {
        return new Response(JSON.stringify({ error: (error as Error).message }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (booking.status === "cancelled" || paidCancellation?.already_cancelled) {
        const repairResult = await repairCancelledBookingCalendarEvent(adminClient, accessToken, booking_id);
        return new Response(JSON.stringify({ ...repairResult, ...paidCancellation }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let bayName = booking.city;
      let coachingHours = 1;
      let coachingCancellationRefundHours: number | null = null;
      if (booking.bay_id) {
        const { data: bay } = await adminClient.from("bays").select("name, coaching_hours, coaching_cancellation_refund_hours").eq("id", booking.bay_id).single();
        if (bay) {
          bayName = bay.name || booking.city;
          coachingHours = bay.coaching_hours || 1;
          coachingCancellationRefundHours = bay.coaching_cancellation_refund_hours ?? null;
        }
      }

      const calendarEmail = await resolveCalendarEmail(adminClient, { bay_id: booking.bay_id, city: booking.city });

      const calTz = calendarEmail ? await getCalendarTimezone(accessToken, calendarEmail) : "UTC";

      // Cancel calendar event. Keep any warning in the response instead of failing silently.
      const calendarCancelError = await cancelBookingCalendarEvent(adminClient, accessToken, booking);

      // Update booking status
      if (!paidCancellation) await adminClient.from("bookings").update({ status: "cancelled", note: booking.note ? `${booking.note} | Admin cancelled` : "Admin cancelled" }).eq("id", booking_id);

      // Refund hours if was confirmed
      let hoursRefunded = 0;
      if (!paidCancellation && booking.status === "confirmed") {
        const isCoaching = booking.session_type === "coaching";
        const hoursToRefund = isCoaching
          ? Math.min(coachingCancellationRefundHours ?? coachingHours, coachingHours)
          : booking.duration_minutes / 60;
        hoursRefunded = hoursToRefund;

        const { data: memberHours } = await adminClient.from("member_hours").select("*").eq("user_id", booking.user_id).single();
        if (memberHours) {
          await adminClient.from("member_hours").update({ hours_used: Math.max(0, memberHours.hours_used - hoursToRefund) }).eq("user_id", booking.user_id);
        }

        const { data: refundTxn } = await adminClient.from("hours_transactions").insert({
          user_id: booking.user_id,
          type: "refund",
          hours: hoursToRefund,
          note: `Admin cancellation refund - ${bayName} - ${formatShortDate(booking.start_time, calTz)}`,
          created_by: userId,
        }).select("id").single();

        // No revenue row for an hours refund: no money moved. The hours ledger
        // above is the record. Zero-value refund rows only added noise to the
        // revenue reports.
      }

      // Reverse paid revenue and auto-generate credit note for guest/walk-in bookings
      const adminDispositionResult = paidCancellation ? { reversed: true, error: undefined } : await handleCancellationDisposition(
        adminClient,
        booking,
        disposition || "advance_credit",
      );
      if (adminDispositionResult.error) {
        console.error(`Cancellation disposition issue for booking ${booking_id}: ${adminDispositionResult.error}`);
      }

      // Claw back loyalty points awarded for this booking
      const pointsClawedBack = paidCancellation?.points_clawed_back ?? await clawbackLoyaltyPoints(adminClient, booking_id, booking.user_id, userId);

      // Notify booking owner
      await adminClient.from("notifications").insert({
        user_id: booking.user_id,
        title: "Booking Cancelled by Admin",
        message: `Your ${booking.session_type === "coaching" ? "coaching" : "bay"} booking at ${bayName} on ${formatDateTime(booking.start_time, calTz)} has been cancelled by admin.${hoursRefunded > 0 ? ` ${hoursRefunded}h refunded.` : ""}`,
        type: "booking",
      });

      // Send cancellation email to user
      const removeFromCalendarUrlAdmin = await generateCancelCalendarUrl(adminClient, booking_id, {
        start: booking.start_time,
        end: booking.end_time,
        summary: `${booking.session_type === "coaching" ? "Coaching" : "Bay"} Booking — ${bayName}`,
        location: `${bayName}, ${booking.city}`,
      });
      // Detect paid vs hours for cancellation email
      const { data: paidTxAdmin } = await adminClient
        .from("revenue_transactions")
        .select("amount, currency")
        .eq("booking_id", booking_id)
        .in("transaction_type", ["payment", "guest_booking"])
        .gt("amount", 0)
        .maybeSingle();
      const paymentMethodAdmin = paidTxAdmin ? "paid" : "hours";

      // Resolve guest email (when booking.user_id is null OR points to guest profile)
      let recipientEmailAdmin: string | null = null;
      if (!booking.user_id) {
        const { data: pgb } = await adminClient
          .from("pending_guest_bookings")
          .select("guest_email")
          .eq("start_time", booking.start_time)
          .eq("bay_id", booking.bay_id)
          .maybeSingle();
        recipientEmailAdmin = pgb?.guest_email || null;
      }

      try {
        await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-notification-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
          body: JSON.stringify({
            user_id: booking.user_id || undefined,
            recipient_email: recipientEmailAdmin || undefined,
            template: "booking_cancelled",
            subject: "🚫 Booking Cancelled by Admin",
            data: {
              bay: bayName,
              city: booking.city,
              date: formatDate(booking.start_time, calTz),
              time: formatTime(booking.start_time, calTz),
              duration: `${booking.duration_minutes} min`,
              hours_refunded: hoursRefunded,
              payment_method: paymentMethodAdmin,
              amount_paid: paidTxAdmin?.amount || null,
              currency: paidTxAdmin?.currency || "INR",
              remove_from_calendar_url: removeFromCalendarUrlAdmin,
            },
          }),
        });
      } catch (e) { console.error("Failed to send cancellation email:", (e as Error).message); }

      // Notify other admins + site-admins about the admin cancellation
      try {
        const memberName = await resolveProfileDisplayName(adminClient, booking.user_id, "A member");
        const adminNotifyIds = await getAdminAndSiteAdminIds(adminClient, booking.city);
        await notifyAdminsInApp(adminClient, adminNotifyIds, "🚫 Booking Cancelled by Admin", `Admin cancelled ${memberName}'s ${booking.session_type === "coaching" ? "coaching" : "bay"} booking at ${bayName} on ${formatDateTime(booking.start_time, calTz)}.`);
        await notifyAdmins(adminClient, adminNotifyIds, "admin_booking_cancelled", "🚫 Booking Cancelled by Admin", {
          member_name: memberName,
          city: booking.city,
          bay: bayName,
          date: formatDate(booking.start_time, calTz),
          time: formatTime(booking.start_time, calTz),
          session_type: booking.session_type,
          hours_refunded: hoursRefunded,
          cancelled_by: "admin",
        });
      } catch (e) { console.error("Failed to notify admins about admin cancellation:", (e as Error).message); }

      const headcountWarning = await refreshParentHeadcount(adminClient, accessToken, booking.parent_booking_id);
      return new Response(
        JSON.stringify({
          success: true,
          calendar_warning: calendarCancelError || headcountWarning,
          ...paidCancellation, refund_warning: adminDispositionResult.error || null,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Cancel coaching session — deletes the coaching_sessions row AND cancels
    // the linked booking (including its Google Calendar event). Allowed only
    // for admins/site-admins or the student who owns the linked booking.
    // Coaches are explicitly NOT permitted to cancel.
    if (action === "cancel_coaching_session") {
      const { session_id } = params;
      if (!session_id || typeof session_id !== "string") {
        return new Response(JSON.stringify({ error: "session_id required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const adminClient = createAdminClient();

      const { data: session } = await adminClient
        .from("coaching_sessions")
        .select("id, booking_id, student_user_id, coach_user_id")
        .eq("id", session_id)
        .maybeSingle();
      if (!session) {
        return new Response(JSON.stringify({ error: "Session not found" }), {
          status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: isAdminOrSite } = await supabase.rpc("is_admin_or_site_admin", { _user_id: userId });

      let booking: any = null;
      if (session.booking_id) {
        const { data: b } = await adminClient
          .from("bookings")
          .select("id, user_id, city, status")
          .eq("id", session.booking_id)
          .maybeSingle();
        booking = b;
      }

      // Authorize: admin/site_admin OR the student who owns the booking.
      // Pre-registered students (no auth account) cannot self-cancel — admin only.
      const isStudent = booking
        ? booking.user_id === userId
        : session.student_user_id === userId;
      if (!isAdminOrSite && !isStudent) {
        return new Response(JSON.stringify({ error: "Only admins or the student can cancel this session" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Site-admin city scoping when a booking exists
      if (isAdminOrSite && booking) {
        const { data: hasCity } = await supabase.rpc("has_city_access", { _user_id: userId, _city: booking.city });
        if (!hasCity) {
          return new Response(JSON.stringify({ error: "You do not have access to this city" }), {
            status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      // Cancel the underlying booking by re-invoking the existing, proven
      // cancellation handler in this same function. This guarantees the
      // calendar event is removed, hours are refunded, points clawed back,
      // and notifications/emails are sent — exactly as today.
      let bookingResult: any = null;
      if (booking?.status === "cancelled") {
        bookingResult = await repairCancelledBookingCalendarEvent(adminClient, accessToken, booking.id);
      } else if (booking) {
        const innerAction = isAdminOrSite ? "admin_cancel_booking" : "cancel_booking";
        const innerRes = await fetch(req.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: req.headers.get("Authorization") ?? "",
            apikey: req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "",
          },
          body: JSON.stringify({ action: innerAction, booking_id: booking.id, disposition: params.disposition }),
        });
        try {
          bookingResult = await linkedCancellationResult(innerRes);
        } catch (error) {
          return new Response(
            JSON.stringify({ error: (error as Error).message }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      // Finally delete the coaching session row
      const { error: delErr } = await adminClient
        .from("coaching_sessions")
        .delete()
        .eq("id", session_id);
      if (delErr) {
        return new Response(
          JSON.stringify({ error: `Booking cancelled but failed to delete session: ${delErr.message}` }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ success: true, booking_cancelled: !!bookingResult, booking_result: bookingResult }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Calendar sync error:", error);
    const msg = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
