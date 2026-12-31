export const WHATSAPP_CITY = "Bengaluru";
export const WHATSAPP_EVENTS = [
  "booking_confirmation",
  "coaching_status_update",
  "upcoming_booking_reminder",
  "invoice_payment_update",
] as const;

export type WhatsAppEvent = typeof WHATSAPP_EVENTS[number];

export function normalizeWhatsappPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  return digits.length >= 11 && digits.length <= 15 ? digits : null;
}

export function invoiceDedupeKey(invoice: {
  id: string;
  amountPaid: number;
  paymentStatus: string | null;
}): string {
  if (invoice.amountPaid <= 0) return `invoice_payment_update:${invoice.id}:issued`;
  return `invoice_payment_update:${invoice.id}:${invoice.paymentStatus || "unknown"}:${invoice.amountPaid.toFixed(2)}`;
}

export function formatWhatsappDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}

export function formatWhatsappTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

export function formatInr(amount: number): string {
  return `INR ${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function whatsappTemplateParameters(input: {
  event: WhatsAppEvent;
  name: string;
  city: string;
  date?: string;
  time?: string;
  coachingStatus?: string;
  invoiceLabel?: string;
  amount?: string;
}): string[] {
  switch (input.event) {
    case "booking_confirmation":
    case "upcoming_booking_reminder":
      return [input.name, input.city, input.date || "", input.time || ""];
    case "coaching_status_update":
      return [input.name, input.date || "", input.city, input.coachingStatus || ""];
    case "invoice_payment_update":
      return [input.name, input.invoiceLabel || "Your invoice", input.city, input.amount || ""];
  }
}
