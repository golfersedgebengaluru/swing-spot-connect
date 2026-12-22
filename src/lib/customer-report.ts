import type { Json } from "@/integrations/supabase/types";

export type CustomerPreset = "all" | "first-time" | "repeat" | "inactive" | "low-hours" | "online" | "renewal-opportunities" | "inactive-repeat";
export type CustomerRow = {
  id: string; user_id: string | null; display_name: string | null; email: string | null; phone: string | null;
  preferred_city: string | null; user_type: string | null; customer_status: string; points: number;
  created_at: string; extended_hours_access: boolean; member_hours_id: string | null;
  hours_purchased: number; hours_used: number; hours_remaining: number;
  first_visit: string | null; last_visit: string | null; next_booking: string | null;
  visit_count: number; lifetime_visits: number; corporate_visits: number; visited_cities: string[];
  period_spend: Record<string, number>; lifetime_spend: Record<string, number>; booking_channel: string;
  period_missing_tax?: number; lifetime_missing_tax?: number;
};
export type CustomerReport = {
  rows: CustomerRow[]; total: number; as_of: string; cities: string[]; timezone: string;
  total_bookings_to_date?: number;
  reconciliation: { completed_online: number; linked: number; ambiguous: number; missing_contact: number; needs_review: number };
  unlinked_revenue: number; missing_revenue_date: number;
  missing_tax_data?: number; spend_tax_basis?: "exclusive";
  exception_details?: CustomerReportException[]; exception_detail_total?: number;
  non_member_billing?: CustomerReportException[]; non_member_billing_count?: number;
  gst_document_reviews?: GstDocumentReview[]; gst_document_review_count?: number;
};
export type CustomerReportException = {
  id: string; profile_id: string | null; customer: string | null; city: string;
  date: string | null; amount: number; currency: string | null; description: string | null;
  reasons: string[]; documents: { id: string; number: string; status: string; type: string }[];
  team_name?: string | null; registration_id?: string | null;
  billing_context?: "team" | "walk_in" | "sale" | null;
};
export function nonMemberBillingLabel(row: CustomerReportException): string {
  if (row.billing_context === "team" || row.team_name) return "Team · Non-member";
  return row.billing_context === "walk_in" ? "Walk-in · Non-member" : "Non-member sale";
}
export type GstDocumentReview = {
  id: string; number: string; type: string; city: string; date: string;
  customer: string | null; total: number; recorded_gst: number;
};
export type CustomerReviewMode = "revenue" | "tax" | "documents" | "non-member";
export function customerExceptionsFor(report: CustomerReport, mode: Exclude<CustomerReviewMode, "documents">) {
  if (mode === "non-member") return report.non_member_billing ?? [];
  return (report.exception_details ?? []).filter(row => row.reasons.some(reason => mode === "tax"
    ? reason !== "Customer link unresolved" && reason !== "Business revenue date missing"
    : reason === "Customer link unresolved" || reason === "Business revenue date missing"));
}
export function parseCustomerReport(value: Json): CustomerReport {
  if (!value || typeof value !== "object" || Array.isArray(value) || !Array.isArray(value.rows) || typeof value.total !== "number") throw new Error("Invalid customer report response");
  for (const row of value.rows) {
    if (!row || typeof row !== "object" || Array.isArray(row) || typeof row.id !== "string" || !Array.isArray(row.visited_cities) || !row.visited_cities.every(city => typeof city === "string") || typeof row.visit_count !== "number" || typeof row.lifetime_visits !== "number" || !row.period_spend || typeof row.period_spend !== "object" || Array.isArray(row.period_spend) || !row.lifetime_spend || typeof row.lifetime_spend !== "object" || Array.isArray(row.lifetime_spend)) throw new Error("Invalid customer summary response");
  }
  return value as unknown as CustomerReport;
}
export function formatCustomerSpend(amounts: Record<string, number> | undefined): string {
  return Object.entries(amounts ?? {}).map(([currency, amount]) => `${currency} ${Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join(" · ") || "—";
}
export function csvCell(value: unknown): string {
  const text = String(value ?? "");
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
export function customerReportCsv(rows: CustomerRow[], categoryNames: ReadonlyMap<string, string> = new Map()): string {
  const columns = ["Profile ID", "Name", "Email", "Phone", "Customer status", "Membership type", "Preferred City", "Visited Locations (all activity)", "Last Visit", "Next Booking", "Visits", "Corporate Visits", "Personal Net Spend (excluding GST)", "Remaining Hours (account-wide, current)", "Points (account-wide, current)", "Booking Channel", "Entries excluded: missing tax"];
  return "\uFEFF" + [columns, ...rows.map(r => [r.id, r.display_name, r.email, r.phone, r.customer_status, categoryNames.get(r.user_type ?? "registered") ?? r.user_type, r.preferred_city, r.visited_cities.join("; "), r.last_visit, r.next_booking, r.visit_count, r.corporate_visits, formatCustomerSpend(r.period_spend), r.member_hours_id ? r.hours_remaining : "", r.points, r.booking_channel, r.period_missing_tax ?? 0])].map(row => row.map(csvCell).join(",")).join("\r\n");
}
