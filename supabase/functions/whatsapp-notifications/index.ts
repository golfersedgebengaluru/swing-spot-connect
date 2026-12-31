import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3.25.76";
import { isServiceRoleToken } from "../_shared/trusted-caller.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import {
  formatInr,
  formatWhatsappDate,
  formatWhatsappTime,
  invoiceDedupeKey,
  normalizeWhatsappPhone,
  WHATSAPP_CITY,
  WHATSAPP_EVENTS,
  whatsappTemplateParameters,
  type WhatsAppEvent,
} from "../_shared/whatsapp-templates.ts";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/whatsapp";
const REMINDER_START_MINUTES = 105;
const REMINDER_END_MINUTES = 135;

const RequestSchema = z.object({
  action: z.enum(["notify", "process"]).default("notify"),
  event: z.enum(WHATSAPP_EVENTS).optional(),
  entityId: z.string().uuid().optional(),
}).superRefine((value, ctx) => {
  if (value.action === "notify" && (!value.event || !value.entityId)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "event and entityId are required for notify" });
  }
});

type Prepared = {
  event: WhatsAppEvent;
  entityId: string;
  dedupeKey: string;
  city: string;
  userId: string;
  template: WhatsAppEvent;
  startTime?: string;
  bookingStatus?: string;
  sessionType?: string;
  invoiceTotal?: number;
  invoiceAmountPaid?: number;
  invoicePaymentStatus?: string;
  invoiceCustomerName?: string | null;
};

type DeliveryResult = { status: "sent" | "failed" | "suppressed" | "duplicate" | "skipped"; error?: string };

function reply(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isEvent(value: string): value is WhatsAppEvent {
  return (WHATSAPP_EVENTS as readonly string[]).includes(value);
}

async function prepareEvent(admin: SupabaseClient, event: WhatsAppEvent, entityId: string): Promise<Prepared | null> {
  if (event === "invoice_payment_update") {
    const { data: invoice, error } = await admin.from("invoices")
      .select("id, customer_user_id, customer_name, city, total, amount_paid, payment_status, status, invoice_type")
      .eq("id", entityId).maybeSingle();
    if (error) throw new Error(`Invoice lookup failed: ${error.message}`);
    if (!invoice || invoice.invoice_type !== "invoice" || invoice.status === "cancelled" ||
        invoice.city !== WHATSAPP_CITY || !invoice.customer_user_id) return null;
    const amountPaid = Number(invoice.amount_paid) || 0;
    return {
      event,
      entityId,
      dedupeKey: invoiceDedupeKey({ id: invoice.id, amountPaid, paymentStatus: invoice.payment_status }),
      city: invoice.city,
      userId: invoice.customer_user_id,
      template: event,
      invoiceTotal: Number(invoice.total) || 0,
      invoiceAmountPaid: amountPaid,
      invoicePaymentStatus: invoice.payment_status || "unknown",
      invoiceCustomerName: invoice.customer_name,
    };
  }

  const { data: booking, error } = await admin.from("bookings")
    .select("id, user_id, city, start_time, status, session_type")
    .eq("id", entityId).maybeSingle();
  if (error) throw new Error(`Booking lookup failed: ${error.message}`);
  if (!booking || booking.city !== WHATSAPP_CITY || !booking.user_id) return null;
  if (event === "booking_confirmation" && booking.status !== "confirmed") return null;
  if (event === "upcoming_booking_reminder" && (booking.status !== "confirmed" || new Date(booking.start_time) <= new Date())) return null;
  if (event === "coaching_status_update" &&
      (booking.session_type !== "coaching" || !["confirmed", "rejected"].includes(booking.status))) return null;

  return {
    event,
    entityId,
    dedupeKey: event === "coaching_status_update"
      ? `${event}:${entityId}:${booking.status}`
      : `${event}:${entityId}`,
    city: booking.city,
    userId: booking.user_id,
    template: event,
    startTime: booking.start_time,
    bookingStatus: booking.status,
    sessionType: booking.session_type,
  };
}

async function updateLog(admin: SupabaseClient, id: string, values: Record<string, unknown>) {
  const { error } = await admin.from("whatsapp_notifications").update({
    ...values,
    updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw new Error(`Notification log update failed: ${error.message}`);
}

async function sendTemplate(template: WhatsAppEvent, recipient: string, parameters: string[]): Promise<string> {
  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  const connectionKey = Deno.env.get("WHATSAPP_API_KEY");
  if (!apiKey || !connectionKey) throw new Error("WhatsApp connection is not configured");

  const response = await fetch(`${GATEWAY_URL}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: recipient,
      type: "template",
      template: {
        name: template,
        language: { code: "en_US" },
        components: [{ type: "body", parameters: parameters.map((text) => ({ type: "text", text })) }],
      },
    }),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`WhatsApp gateway ${response.status}: ${body.slice(0, 800)}`);
  const result = JSON.parse(body);
  const messageId = result?.messages?.[0]?.id;
  if (!messageId) throw new Error(`WhatsApp gateway returned no message id: ${body.slice(0, 800)}`);
  return messageId;
}

async function deliver(admin: SupabaseClient, prepared: Prepared, existingLogId?: string): Promise<DeliveryResult> {
  let logId = existingLogId;
  if (logId) {
    const { data, error } = await admin.from("whatsapp_notifications")
      .update({ status: "sending", error: null, updated_at: new Date().toISOString() })
      .eq("id", logId).eq("status", "pending").select("id").maybeSingle();
    if (error) throw new Error(`Notification claim failed: ${error.message}`);
    if (!data) return { status: "duplicate" };
  } else {
    const { data, error } = await admin.from("whatsapp_notifications").insert({
      dedupe_key: prepared.dedupeKey,
      event_type: prepared.event,
      entity_id: prepared.entityId,
      city: prepared.city,
      user_id: prepared.userId,
      template: prepared.template,
      status: "sending",
    }).select("id").single();
    if (error?.code === "23505") return { status: "duplicate" };
    if (error) throw new Error(`Notification log insert failed: ${error.message}`);
    logId = data.id;
  }

  const [{ data: profile, error: profileError }, { data: preferences, error: preferencesError }] = await Promise.all([
    admin.from("profiles").select("display_name, phone").eq("user_id", prepared.userId).maybeSingle(),
    admin.from("email_preferences").select("whatsapp_notifications, whatsapp_consent_phone").eq("user_id", prepared.userId).maybeSingle(),
  ]);
  if (profileError) throw new Error(`Profile lookup failed: ${profileError.message}`);
  if (preferencesError) throw new Error(`Preference lookup failed: ${preferencesError.message}`);

  const recipient = normalizeWhatsappPhone(profile?.phone);
  const consentPhone = normalizeWhatsappPhone(preferences?.whatsapp_consent_phone);
  let suppressionReason: string | null = null;
  if (!preferences?.whatsapp_notifications) suppressionReason = "not_opted_in";
  else if (!recipient) suppressionReason = "missing_phone";
  else if (consentPhone && consentPhone !== recipient) suppressionReason = "phone_changed";

  if (suppressionReason) {
    await updateLog(admin, logId!, { status: "suppressed", error: suppressionReason });
    return { status: "suppressed", error: suppressionReason };
  }

  const name = profile?.display_name || prepared.invoiceCustomerName || "there";
  const parameters = whatsappTemplateParameters({
    event: prepared.event,
    name,
    city: prepared.city,
    date: prepared.startTime ? formatWhatsappDate(prepared.startTime) : undefined,
    time: prepared.startTime ? formatWhatsappTime(prepared.startTime) : undefined,
    coachingStatus: prepared.bookingStatus,
    invoiceLabel: prepared.invoiceAmountPaid && prepared.invoiceAmountPaid > 0 ? "Your payment receipt" : "Your invoice",
    amount: formatInr(prepared.invoiceAmountPaid && prepared.invoiceAmountPaid > 0 ? prepared.invoiceAmountPaid : prepared.invoiceTotal || 0),
  });

  try {
    const providerMessageId = await sendTemplate(prepared.template, recipient!, parameters);
    await updateLog(admin, logId!, {
      status: "sent",
      recipient,
      provider_message_id: providerMessageId,
      sent_at: new Date().toISOString(),
      error: null,
    });
    return { status: "sent" };
  } catch (error) {
    const message = (error as Error).message.slice(0, 1000);
    await updateLog(admin, logId!, { status: "failed", recipient, error: message });
    return { status: "failed", error: message };
  }
}

async function processNotifications(admin: SupabaseClient) {
  const summary = { pending: 0, reminders: 0, sent: 0, failed: 0, suppressed: 0, duplicate: 0, skipped: 0 };
  const { data: pending, error: pendingError } = await admin.from("whatsapp_notifications")
    .select("id, event_type, entity_id").eq("status", "pending").order("created_at", { ascending: true }).limit(50);
  if (pendingError) throw new Error(`Pending notification lookup failed: ${pendingError.message}`);

  for (const row of pending || []) {
    summary.pending += 1;
    if (!row.entity_id || !isEvent(row.event_type)) {
      await updateLog(admin, row.id, { status: "failed", error: "Invalid queued notification" });
      summary.failed += 1;
      continue;
    }
    const prepared = await prepareEvent(admin, row.event_type, row.entity_id);
    if (!prepared) {
      await updateLog(admin, row.id, { status: "suppressed", error: "event_no_longer_eligible" });
      summary.suppressed += 1;
      continue;
    }
    const result = await deliver(admin, prepared, row.id);
    summary[result.status] += 1;
  }

  const now = Date.now();
  const windowStart = new Date(now + REMINDER_START_MINUTES * 60_000).toISOString();
  const windowEnd = new Date(now + REMINDER_END_MINUTES * 60_000).toISOString();
  const { data: bookings, error: bookingsError } = await admin.from("bookings")
    .select("id").eq("city", WHATSAPP_CITY).eq("status", "confirmed").is("parent_booking_id", null)
    .not("user_id", "is", null).gte("start_time", windowStart).lt("start_time", windowEnd)
    .order("start_time", { ascending: true }).limit(100);
  if (bookingsError) throw new Error(`Reminder booking lookup failed: ${bookingsError.message}`);

  for (const booking of bookings || []) {
    summary.reminders += 1;
    const prepared = await prepareEvent(admin, "upcoming_booking_reminder", booking.id);
    if (!prepared) {
      summary.skipped += 1;
      continue;
    }
    const result = await deliver(admin, prepared);
    summary[result.status] += 1;
  }
  return summary;
}

export async function handleWhatsappNotifications(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ success: false, error: "Method not allowed" });

  try {
    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > 8_000) return reply({ success: false, error: "Request body too large" });
    const parsed = RequestSchema.safeParse(await req.json());
    if (!parsed.success) return reply({ success: false, error: "Invalid request", details: parsed.error.flatten() });

    const serviceCall = isServiceRoleToken(req.headers.get("Authorization"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
    if (!serviceCall) {
      const cronFailure = authenticateCronRequest(req);
      if (cronFailure) return reply({ success: false, error: "Unauthorized" });
      if (parsed.data.action !== "process") return reply({ success: false, error: "Only the scheduled processor may use cron authentication" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) return reply({ success: false, error: "Server configuration error" });
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    if (parsed.data.action === "process") {
      const summary = await processNotifications(admin);
      return reply({ success: true, ...summary });
    }

    const prepared = await prepareEvent(admin, parsed.data.event!, parsed.data.entityId!);
    if (!prepared) return reply({ success: true, status: "skipped" });
    const result = await deliver(admin, prepared);
    return reply({ success: result.status !== "failed", ...result });
  } catch (error) {
    console.error("WhatsApp notification processing failed:", (error as Error).message);
    return reply({ success: false, error: (error as Error).message });
  }
}

Deno.serve(handleWhatsappNotifications);
